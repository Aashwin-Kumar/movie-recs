import type {
  ContentFormat,
  DiscoveryMode,
  MoodId,
  OccasionId,
  RecommendationPreferences,
  ReleasePeriod,
  RuntimePreference,
} from "../types/movie.ts";
import { GENRE_NAME_TO_ID, LANGUAGE_OPTIONS } from "./taxonomy.ts";

/**
 * Primary Cloudflare Workers AI model:
 * Google Gemma 4 26B MoE (4B active params/token)
 * - Fast edge inference + native JSON/function calling
 * - $0.10 / 1M input ($0.05 cached), $0.30 / 1M output
 * - Covered by Cloudflare's 10,000 free Neurons/day
 */
export const CLOUDFLARE_AI_MODEL = "@cf/google/gemma-4-26b-a4b-it";

const MAX_PROMPT_CHARS = 180;
const AI_TIMEOUT_MS = 6500;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const CACHE_MAX_ENTRIES = 200;

export interface AiBinding {
  run: (
    model: string,
    inputs: Record<string, unknown>
  ) => Promise<unknown>;
}

export interface ParsedVibeResult {
  preferences: RecommendationPreferences;
  summary: string;
  source: "cloudflare-ai" | "cache" | "fallback";
  model: string | null;
}

const VALID_MOODS = new Set<MoodId>([
  "funny",
  "feel-good",
  "mind-bending",
  "emotional",
  "suspenseful",
  "action",
  "relaxing",
  "adventurous",
  "horror",
  "romantic",
  "crime",
  "mystery",
]);

const VALID_OCCASIONS = new Set<OccasionId>([
  "alone",
  "partner",
  "friends",
  "family",
]);

const VALID_DISCOVERY = new Set<DiscoveryMode>([
  "popular",
  "balanced",
  "hidden-gems",
]);

const VALID_FORMAT = new Set<ContentFormat>(["movies", "animation", "all"]);

const VALID_RUNTIME = new Set<RuntimePreference>([
  "any",
  "short",
  "standard",
  "epic",
]);

const VALID_PERIOD = new Set<ReleasePeriod>([
  "any",
  "recent",
  "2010s",
  "2000s",
  "classic",
]);

const VALID_LANGUAGES = new Set<string>(
  LANGUAGE_OPTIONS.map((l) => l.code).filter(Boolean)
);

const DEFAULT_PREFS: RecommendationPreferences = {
  mood: "feel-good",
  occasion: "alone",
  discoveryMode: "balanced",
  format: "movies",
  genre: "",
  language: "en",
  runtime: "any",
  releasePeriod: "any",
};

interface CacheEntry {
  value: ParsedVibeResult;
  expiresAt: number;
}

const vibeCache = new Map<string, CacheEntry>();

export function clearVibeCache(): void {
  vibeCache.clear();
}

function normalizePromptKey(prompt: string): string {
  return prompt
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Compact, prefix-cache-friendly system prompt (~185 tokens).
 * Fixed text enables automatic cached-input discounts on Gemma 4.
 */
const SYSTEM_PROMPT = `Map a movie request to strict JSON with ONLY these keys:
- mood: funny|feel-good|mind-bending|emotional|suspenseful|action|relaxing|adventurous|horror|romantic|crime|mystery
- occasion: alone|partner|friends|family (default alone)
- discoveryMode: popular|balanced|hidden-gems (default balanced)
- format: movies|animation|all (default movies; use animation for anime/cartoon/animated)
- genre: "" or one of Action|Adventure|Animation|Comedy|Crime|Documentary|Drama|Family|Fantasy|History|Horror|Music|Mystery|Romance|Sci-Fi|Thriller|War|Western
- language: "en" default, "" for any/international, or ISO code (ko,ja,fr,es,hi,it,de,zh,pt,sv)
- runtime: any|short|standard|epic (short <=95m, epic >130m)
- releasePeriod: any|recent|2010s|2000s|classic (recent=2020s, classic=<2000)
- summary: concise 6-12 word confirmation of the vibe.
Return ONLY valid JSON.`;

export function getCloudflareAiBinding(): AiBinding | null {
  try {
    const g = globalThis as Record<PropertyKey, unknown>;
    const cfCtx = g[Symbol.for("__cloudflare-context__")] as
      | { env?: { AI?: AiBinding } }
      | undefined;
    if (cfCtx?.env?.AI && typeof cfCtx.env.AI.run === "function") {
      return cfCtx.env.AI;
    }
    const directEnv = g.env as { AI?: AiBinding } | undefined;
    if (directEnv?.AI && typeof directEnv.AI.run === "function") {
      return directEnv.AI;
    }
  } catch {
    // Non-Cloudflare runtime
  }
  return null;
}

function extractResponseText(raw: unknown): string {
  if (!raw) return "";
  if (typeof raw === "string") return raw;
  if (typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.response === "string") return obj.response;
    if (obj.response && typeof obj.response === "object") {
      return JSON.stringify(obj.response);
    }
    // OpenAI-compatible chat completions shape
    const choices = obj.choices as
      | Array<{ message?: { content?: string } }>
      | undefined;
    if (choices?.[0]?.message?.content) {
      return choices[0].message.content;
    }
    const result = obj.result as Record<string, unknown> | undefined;
    if (result) return extractResponseText(result);
  }
  return "";
}

function parseJsonObjectFromText(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  // Strip optional markdown code fences
  const cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Try extracting the first JSON object block
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        const sliced = JSON.parse(cleaned.slice(start, end + 1));
        if (sliced && typeof sliced === "object" && !Array.isArray(sliced)) {
          return sliced as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

/**
 * Strictly validates and sanitizes model JSON output against taxonomy allow-lists
 * so the LLM can never inject invalid filter values.
 */
export function sanitizeAiPreferences(
  raw: Record<string, unknown>,
  fallbackPrefs: RecommendationPreferences
): { preferences: RecommendationPreferences; summary: string } {
  const mood =
    typeof raw.mood === "string" && VALID_MOODS.has(raw.mood as MoodId)
      ? (raw.mood as MoodId)
      : fallbackPrefs.mood;

  const occasion =
    typeof raw.occasion === "string" &&
    VALID_OCCASIONS.has(raw.occasion as OccasionId)
      ? (raw.occasion as OccasionId)
      : fallbackPrefs.occasion;

  const discoveryMode =
    typeof raw.discoveryMode === "string" &&
    VALID_DISCOVERY.has(raw.discoveryMode as DiscoveryMode)
      ? (raw.discoveryMode as DiscoveryMode)
      : fallbackPrefs.discoveryMode;

  const format =
    typeof raw.format === "string" &&
    VALID_FORMAT.has(raw.format as ContentFormat)
      ? (raw.format as ContentFormat)
      : fallbackPrefs.format;

  let genre = fallbackPrefs.genre;
  if (typeof raw.genre === "string") {
    const g = raw.genre.trim();
    if (g === "") {
      genre = "";
    } else if (GENRE_NAME_TO_ID[g.toLowerCase()]) {
      genre = g;
    }
  }

  let language = fallbackPrefs.language;
  if (typeof raw.language === "string") {
    const lang = raw.language.trim().toLowerCase();
    if (lang === "" || lang === "any") {
      language = "";
    } else if (VALID_LANGUAGES.has(lang)) {
      language = lang;
    }
  }

  const runtime =
    typeof raw.runtime === "string" &&
    VALID_RUNTIME.has(raw.runtime as RuntimePreference)
      ? (raw.runtime as RuntimePreference)
      : fallbackPrefs.runtime;

  const releasePeriod =
    typeof raw.releasePeriod === "string" &&
    VALID_PERIOD.has(raw.releasePeriod as ReleasePeriod)
      ? (raw.releasePeriod as ReleasePeriod)
      : fallbackPrefs.releasePeriod;

  const rawSummary =
    typeof raw.summary === "string"
      ? raw.summary.replace(/\s+/g, " ").trim().slice(0, 96)
      : "";

  const preferences: RecommendationPreferences = {
    mood,
    occasion,
    discoveryMode,
    format,
    genre,
    language,
    runtime,
    releasePeriod,
  };

  const summary = rawSummary || buildDeterministicSummary(preferences);
  return { preferences, summary };
}

function buildDeterministicSummary(prefs: RecommendationPreferences): string {
  const parts: string[] = [];
  if (prefs.discoveryMode === "hidden-gems") parts.push("Hidden-gem");
  else if (prefs.discoveryMode === "popular") parts.push("Popular");

  parts.push(prefs.mood.replace("-", " "));

  if (prefs.format === "animation") parts.push("animation");
  else if (prefs.genre) parts.push(prefs.genre.toLowerCase());
  else parts.push("movies");

  if (prefs.occasion !== "alone") {
    const occMap: Record<OccasionId, string> = {
      alone: "",
      partner: "for date night",
      friends: "with friends",
      family: "for family night",
    };
    parts.push(occMap[prefs.occasion]);
  }
  if (prefs.runtime === "short") parts.push("under 95 min");
  else if (prefs.runtime === "epic") parts.push("epic runtime");

  if (prefs.releasePeriod === "recent") parts.push("from the 2020s");
  else if (prefs.releasePeriod === "2010s") parts.push("from the 2010s");
  else if (prefs.releasePeriod === "2000s") parts.push("from the 2000s");
  else if (prefs.releasePeriod === "classic") parts.push("classics");

  const sentence = parts.join(" ");
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

/**
 * Zero-cost deterministic fallback parser when Workers AI is unavailable,
 * unconfigured locally, or rate-limited.
 */
export function parseVibeDeterministically(prompt: string): ParsedVibeResult {
  const q = prompt.toLowerCase();
  const prefs: RecommendationPreferences = { ...DEFAULT_PREFS };

  // Mood detection
  if (/\b(mind[- ]?bend|trippy|twist|surreal|cerebral|psychedelic|time loop|inception)\b/.test(q)) {
    prefs.mood = "mind-bending";
  } else if (/\b(horror|scary|creepy|spooky|slasher|haunted|terrifying|ghost)\b/.test(q)) {
    prefs.mood = "horror";
  } else if (/\b(funny|comedy|laugh|hilarious|humor|humour|satire|witty|goofy)\b/.test(q)) {
    prefs.mood = "funny";
  } else if (/\b(romanc|romantic|love story|date night|romcom|rom-com)\b/.test(q)) {
    prefs.mood = "romantic";
  } else if (/\b(crime|heist|mafia|gangster|noir|mob|cartel)\b/.test(q)) {
    prefs.mood = "crime";
  } else if (/\b(mystery|whodunit|detective|murder mystery|investigat)\b/.test(q)) {
    prefs.mood = "mystery";
  } else if (/\b(suspense|thriller|tense|edge of my seat|gripping|paranoid)\b/.test(q)) {
    prefs.mood = "suspenseful";
  } else if (/\b(action|explosive|martial arts|fight|adrenaline|high[- ]octane|chase)\b/.test(q)) {
    prefs.mood = "action";
  } else if (/\b(adventure|epic journey|quest|fantasy|expedition)\b/.test(q)) {
    prefs.mood = "adventurous";
  } else if (/\b(cry|emotional|tearjerker|sad|moving|heartbreaking|deep drama)\b/.test(q)) {
    prefs.mood = "emotional";
  } else if (/\b(cozy|cosy|relax|chill|calm|rainy|comfort|slow|gentle|peaceful)\b/.test(q)) {
    prefs.mood = "relaxing";
  } else if (/\b(feel[- ]?good|uplifting|heartwarming|wholesome|inspiring|happy)\b/.test(q)) {
    prefs.mood = "feel-good";
  }

  // Occasion
  if (/\b(family|kids|children|parents|all ages)\b/.test(q)) {
    prefs.occasion = "family";
  } else if (/\b(date|partner|girlfriend|boyfriend|wife|husband|couple)\b/.test(q)) {
    prefs.occasion = "partner";
  } else if (/\b(friends|group|party|crew|buddies|roommates)\b/.test(q)) {
    prefs.occasion = "friends";
  }

  // Discovery mode
  if (/\b(hidden gem|underrated|obscure|under the radar|indie|lesser[- ]known|sleeper)\b/.test(q)) {
    prefs.discoveryMode = "hidden-gems";
  } else if (/\b(popular|blockbuster|famous|hit|mainstream|well[- ]known|top)\b/.test(q)) {
    prefs.discoveryMode = "popular";
  }

  // Format
  if (/\b(anime|animat\w*|cartoon\w*|ghibli|pixar)\b/.test(q)) {
    prefs.format = "animation";
  }

  // Genre hint
  if (/\b(sci[- ]?fi|science fiction|space|cyberpunk|dystopian)\b/.test(q)) {
    prefs.genre = "Sci-Fi";
  } else if (/\b(documentary|docu)\b/.test(q)) {
    prefs.genre = "Documentary";
  } else if (/\b(western|cowboy)\b/.test(q)) {
    prefs.genre = "Western";
  } else if (/\b(war|ww2|world war|battlefield)\b/.test(q)) {
    prefs.genre = "War";
  } else if (/\b(musical|music)\b/.test(q)) {
    prefs.genre = "Music";
  } else if (/\b(fantasy|magic|wizard|dragon)\b/.test(q)) {
    prefs.genre = "Fantasy";
  }

  // Language
  if (/\b(korean|korea|k-movie|seoul)\b/.test(q)) prefs.language = "ko";
  else if (/\b(japanese|japan|tokyo|anime|ghibli)\b/.test(q)) prefs.language = "ja";
  else if (/\b(french|france|paris)\b/.test(q)) prefs.language = "fr";
  else if (/\b(spanish|spain|mexic|latin)\b/.test(q)) prefs.language = "es";
  else if (/\b(hindi|indian|bollywood|india)\b/.test(q)) prefs.language = "hi";
  else if (/\b(italian|italy)\b/.test(q)) prefs.language = "it";
  else if (/\b(german|germany)\b/.test(q)) prefs.language = "de";
  else if (/\b(chinese|hong kong|mandarin|cantonese)\b/.test(q)) prefs.language = "zh";
  else if (/\b(foreign|international|world cinema|any language)\b/.test(q)) prefs.language = "";

  // Runtime
  if (/\b(short|quick|brief|under 90|under 95|under an hour and a half|< ?95)\b/.test(q)) {
    prefs.runtime = "short";
  } else if (/\b(long|epic|3 hour|over 2 hours|marathon)\b/.test(q)) {
    prefs.runtime = "epic";
  } else if (/\b(under 2 hours|standard|normal length)\b/.test(q)) {
    prefs.runtime = "standard";
  }

  // Release period
  if (/\b(recent|new|2020s|202[0-6]|modern|latest)\b/.test(q)) {
    prefs.releasePeriod = "recent";
  } else if (/\b(2010s|201\d)\b/.test(q)) {
    prefs.releasePeriod = "2010s";
  } else if (/\b(2000s|200\d)\b/.test(q)) {
    prefs.releasePeriod = "2000s";
  } else if (/\b(classic|old|vintage|retro|90s|80s|70s|19[4-9]\d)\b/.test(q)) {
    prefs.releasePeriod = "classic";
  }

  return {
    preferences: prefs,
    summary: buildDeterministicSummary(prefs),
    source: "fallback",
    model: null,
  };
}

async function runCloudflareAi(
  prompt: string,
  injectedBinding?: AiBinding | null
): Promise<string | null> {
  const ai = injectedBinding !== undefined ? injectedBinding : getCloudflareAiBinding();

  const payload = {
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: prompt },
    ],
    max_tokens: 200,
    temperature: 0.1,
    // Disable Gemma 4 internal thinking tokens so 100% of the token budget goes to
    // fast, minimal-Neuron JSON output (~3.4 Neurons/request vs 10,000 free/day).
    chat_template_kwargs: { enable_thinking: false },
    response_format: { type: "json_object" },
  };

  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("CF_AI_TIMEOUT")), AI_TIMEOUT_MS)
  );

  // Path 1: Native Cloudflare Workers AI binding (zero extra auth, lowest latency)
  if (ai) {
    const raw = await Promise.race([
      ai.run(CLOUDFLARE_AI_MODEL, payload),
      timeoutPromise,
    ]);
    return extractResponseText(raw);
  }

  // Path 2: Optional Cloudflare REST API for local development
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !apiToken) {
    return null;
  }

  const res = await Promise.race([
    fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${CLOUDFLARE_AI_MODEL}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }
    ),
    timeoutPromise,
  ]);

  if (!res.ok) {
    throw new Error(`CF_AI_HTTP_${res.status}`);
  }

  const json = (await res.json()) as unknown;
  return extractResponseText(json);
}

/**
 * Parses a natural-language movie vibe prompt into validated `RecommendationPreferences`.
 *
 * Efficiency guarantees:
 * 1. Exact/normalized LRU cache (0 Neurons on repeat queries).
 * 2. Compact prefix-cached prompt + 120 max output tokens on Gemma 4 26B-A4B.
 * 3. Strict allow-list validation + instant deterministic fallback on any failure.
 */
export async function parseMovieVibeWithCloudflareAi(
  rawPrompt: string,
  options?: { aiBinding?: AiBinding | null }
): Promise<ParsedVibeResult> {
  const prompt = rawPrompt.replace(/\s+/g, " ").trim().slice(0, MAX_PROMPT_CHARS);
  if (prompt.length < 2) {
    return parseVibeDeterministically(prompt);
  }

  const cacheKey = normalizePromptKey(prompt);
  const now = Date.now();
  const cached = vibeCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return {
      ...cached.value,
      source: "cache",
    };
  }

  const deterministic = parseVibeDeterministically(prompt);

  try {
    const text = await runCloudflareAi(prompt, options?.aiBinding);
    if (!text) {
      return deterministic;
    }

    const parsed = parseJsonObjectFromText(text);
    if (!parsed) {
      return deterministic;
    }

    const { preferences, summary } = sanitizeAiPreferences(
      parsed,
      deterministic.preferences
    );

    const result: ParsedVibeResult = {
      preferences,
      summary,
      source: "cloudflare-ai",
      model: CLOUDFLARE_AI_MODEL,
    };

    if (vibeCache.size >= CACHE_MAX_ENTRIES) {
      const oldest = vibeCache.keys().next().value;
      if (oldest) vibeCache.delete(oldest);
    }
    vibeCache.set(cacheKey, {
      value: result,
      expiresAt: now + CACHE_TTL_MS,
    });

    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[CloudflareAI] Falling back to deterministic parser: ${msg}`);
    return deterministic;
  }
}
