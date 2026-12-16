import type { MovieRecord, RecommendedMovie } from "../types/movie.ts";
import { validateVibeInput } from "./inputGate.ts";
import { createRequestId, logStructuredError } from "./logger.ts";
import { isSameFranchise } from "./similarity.ts";
import {
  discoverMoviesByStrictFilters,
  enrichTopTmdbMovies,
  resolveGenreNameToTmdbId,
  searchTmdbMovieByTitleAndYear,
  type StrictDiscoveryFilters,
} from "./tmdb.ts";
import {
  getCloudflareAiBinding,
  type AiBinding,
} from "./cloudflareAi.ts";

/**
 * Fast-path Cloudflare Workers AI model (~2.2s vs ~16-32s on Gemma 4 26B)
 * while maintaining high-quality structured JSON + movie-specific pitches.
 */
export const AI_VIBE_FAST_MODEL = "@cf/meta/llama-3.1-8b-instruct-fast";

const AI_PIPELINE_CACHE_TTL_MS = 30 * 60 * 1000;
const AI_PIPELINE_CACHE_MAX = 100;
const aiPipelineCache = new Map<
  string,
  { value: Extract<AiPipelineResult, { ok: true }>; expiresAt: number }
>();

export const AI_PIPELINE_ERROR_MESSAGE =
  "Couldn't lock in a solid match right now. Hit Refresh or tweak your vibe to try again.";

export interface AiCandidate {
  title: string;
  year: number;
  why: string;
}

export interface StructuredAiVibePayload {
  vibe_summary: string;
  filters: StrictDiscoveryFilters;
  candidates: AiCandidate[];
}

export interface AiPipelineDeps {
  aiBinding?: AiBinding | null;
  callLlm?: (prompt: string, requestId: string) => Promise<unknown>;
  searchCandidate?: (
    title: string,
    year: number,
    requestId: string
  ) => Promise<MovieRecord | null>;
  discoverFallback?: (
    filters: StrictDiscoveryFilters,
    options: { excludeIds: number[]; page: number; requestId: string }
  ) => Promise<MovieRecord[]>;
  enrichMovies?: (
    movies: RecommendedMovie[],
    region: string
  ) => Promise<RecommendedMovie[]>;
}

export type AiPipelineResult =
  | {
      ok: true;
      requestId: string;
      model: string;
      vibe_summary: string;
      filters: StrictDiscoveryFilters;
      recommendations: RecommendedMovie[];
      source: "ai+tmdb";
      verifiedFromAiCount: number;
      backfilledCount: number;
    }
  | {
      ok: false;
      requestId: string;
      statusCode: 400 | 502 | 503;
      code: string;
      error: string;
    };

const AI_TIMEOUT_MS = 12000;
const AI_MAX_TOKENS = 780;
const REQUIRED_CANDIDATE_COUNT = 6;

export const STRUCTURED_VIBE_SYSTEM_PROMPT = [
  "You are Film Recommender's strict structured-intent movie parser and film curator.",
  "Return ONLY a single valid JSON object matching this exact contract (no markdown, no code fences, no commentary):",
  '{"vibe_summary":string,"filters":{"year_min":number|null,"year_max":number|null,"genres":string[],"min_rating":number,"hidden_gem":boolean},"candidates":[{"title":string,"year":number,"why":string}]}',
  "Rules:",
  "- vibe_summary: Write a natural, human sentence-case summary (<= 14 words), e.g. 'Classic 1980s comedies packed with iconic laughs and nostalgia.' NEVER echo raw ALL-CAPS user input, stuff keywords like 'film recommender', or use boilerplate like 'Hand-picked ... picks'.",
  "- filters.year_min / year_max: Exact 4-digit inclusive bounds whenever the user implies any decade or era. Treat '60'/'60s'/'1960s'/'sixties' as 1960-1969, '70'/'70s'/'1970s'/'seventies' as 1970-1979, '80'/'80s'/'80\\'s'/'1980s'/'eighties' as 1980-1989, '90'/'90s'/'90\\'s'/'1990s'/'nineties' as 1990-1999, '00'/'2000s' as 2000-2009, '10'/'2010s' as 2010-2019, '20'/'2020s' as 2020-2029. Otherwise null.",
  "- filters.genres: Canonical TMDB genre names matching the prompt (e.g. ['Comedy'] or ['Thriller', 'Crime']).",
  "- filters.min_rating: Number between 6.0 and 8.0 (default 6.8).",
  "- filters.hidden_gem: true only if user asks for underrated, obscure, indie, or hidden gem films.",
  `- candidates: ALWAYS return exactly ${REQUIRED_CANDIDATE_COUNT} real, distinct theatrical feature films from DIFFERENT franchises (never two entries from the same series/sequel). Use exact canonical official release titles paired with verified release years so entities resolve cleanly. Every film MUST strictly satisfy filters.`,
  "- For each candidate's `why` field (Information Gain & Anti-Boilerplate): Write 25 to 35 words max (2 punchy sentences) referencing concrete film-specific traits (tone, pacing, narrative hook, directorial style, or era feel). Use natural film-lover vocabulary, zero generic template filler, zero spoilers, never mention the user's prompt verbatim, and match the film's true tone.",
].join("\n");

const GENRE_KEYWORDS: Array<[RegExp, string]> = [
  [/\b(thriller|thrillers|suspense|suspenseful|tense|paranoid)\b/i, "Thriller"],
  [/\b(crime|heist|noir|gangster|mob|mafia|cartel|detective)\b/i, "Crime"],
  [/\b(horror|scary|spooky|slasher|haunted|supernatural|creepy)\b/i, "Horror"],
  [/\b(comedy|comedies|funny|hilarious|laugh|laughs|rom-?com|satire)\b/i, "Comedy"],
  [/\b(sci-?fi|science fiction|cyberpunk|space|dystopian|time travel)\b/i, "Science Fiction"],
  [/\b(action|adrenaline|martial arts|spy|espionage)\b/i, "Action"],
  [/\b(mystery|mysteries|whodunit|puzzle|twist|mind-?bending)\b/i, "Mystery"],
  [/\b(romance|romantic|love story|date night|rom-?com)\b/i, "Romance"],
  [/\b(drama|dramas|emotional|tearjerker|melancholy|grief|coming of age)\b/i, "Drama"],
  [/\b(animation|animated|anime|pixar|ghibli)\b/i, "Animation"],
  [/\b(family|kids|all ages)\b/i, "Family"],
  [/\b(fantasy|magical|mythical)\b/i, "Fantasy"],
  [/\b(adventure|quest|expedition|survival)\b/i, "Adventure"],
  [/\b(war|ww2|wwii|military|battlefield)\b/i, "War"],
  [/\b(western|westerns|cowboy|frontier)\b/i, "Western"],
  [/\b(documentary|documentaries|docu)\b/i, "Documentary"],
  [/\b(history|historical|period piece|biopic)\b/i, "History"],
];

/**
 * Deterministically extracts hard user constraints (decade/year bounds, genres,
 * hidden_gem) from the raw prompt so the post-verification gate enforces them
 * even if the LLM omits a filter field.
 *
 * Handles: "80 comedy movies", "80s", "80's", "1980s", "eighties", and the same
 * patterns for 60s, 70s, 90s, 00s/2000s, 10s/2010s, 20s/2020s.
 */
export function extractHardPromptConstraints(prompt: string): StrictDiscoveryFilters {
  let yearMin: number | null = null;
  let yearMax: number | null = null;

  const fullDecadeMatch = prompt.match(/\b(19[2-9]0|20[0-2]0)'?s\b/i);
  const short1900sMatch = prompt.match(/\b([2-9]0)'?s\b/i);
  const short2000sMatch = prompt.match(/\b(00|10|20)'?s\b/i);
  // Bare 2-digit decade paired with movie/genre intent (e.g. "80 comedy movies", "90 thriller")
  // Explicitly excludes runtime durations like "80 min", "90m", "80 minutes", or percentages
  const bare1900sDecadeMatch = prompt.match(
    /(?<!under\s|over\s|below\s|above\s|around\s|less than\s|more than\s)\b([6-9]0)\b(?!\s*(?:min|mins|minute|minutes|m\b|%|percent))/i
  );
  const bare2000sDecadeMatch = prompt.match(
    /(?<!under\s|over\s|below\s|above\s|around\s|less than\s|more than\s)\b(00)\b(?!\s*(?:min|mins|minute|minutes|m\b|%|percent))/i
  );
  const exactYearMatch = prompt.match(/\b(19[2-9]\d|20[0-2]\d)\b/);

  if (fullDecadeMatch) {
    const start = Number(fullDecadeMatch[1]);
    yearMin = start;
    yearMax = start + 9;
  } else if (short1900sMatch) {
    const dec = Number(short1900sMatch[1]);
    yearMin = 1900 + dec;
    yearMax = 1900 + dec + 9;
  } else if (short2000sMatch) {
    const dec = Number(short2000sMatch[1]);
    yearMin = 2000 + dec;
    yearMax = 2000 + dec + 9;
  } else if (/\bnineties\b/i.test(prompt)) {
    yearMin = 1990;
    yearMax = 1999;
  } else if (/\beighties\b/i.test(prompt)) {
    yearMin = 1980;
    yearMax = 1989;
  } else if (/\bseventies\b/i.test(prompt)) {
    yearMin = 1970;
    yearMax = 1979;
  } else if (/\bsixties\b/i.test(prompt)) {
    yearMin = 1960;
    yearMax = 1969;
  } else if (bare1900sDecadeMatch) {
    const dec = Number(bare1900sDecadeMatch[1]);
    yearMin = 1900 + dec;
    yearMax = 1900 + dec + 9;
  } else if (bare2000sDecadeMatch) {
    yearMin = 2000;
    yearMax = 2009;
  } else if (exactYearMatch) {
    const y = Number(exactYearMatch[1]);
    yearMin = y;
    yearMax = y;
  }

  const genres: string[] = [];
  for (const [re, genreName] of GENRE_KEYWORDS) {
    if (re.test(prompt) && !genres.includes(genreName)) {
      genres.push(genreName);
    }
  }

  const hiddenGem = /\b(hidden gem|underrated|obscure|under the radar|indie|lesser-?known)\b/i.test(
    prompt
  );

  return {
    year_min: yearMin,
    year_max: yearMax,
    genres,
    min_rating: 6.8,
    hidden_gem: hiddenGem,
  };
}

function extractTextFromAiEnvelope(json: Record<string, unknown>): string | null {
  const result = (json.result ?? json) as Record<string, unknown>;
  if (typeof result.response === "string") return result.response;
  if (result.response && typeof result.response === "object") {
    return JSON.stringify(result.response);
  }
  const choices = result.choices;
  if (Array.isArray(choices) && choices.length > 0) {
    const msg = (choices[0] as Record<string, unknown>)?.message as
      | Record<string, unknown>
      | undefined;
    if (typeof msg?.content === "string") return msg.content;
  }
  return null;
}

function parseJsonFromRawLlmOutput(raw: unknown): Record<string, unknown> | null {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    if ("vibe_summary" in obj && "filters" in obj && "candidates" in obj) {
      return obj;
    }
    const text = extractTextFromAiEnvelope(obj);
    if (text) {
      return parseJsonFromRawLlmOutput(text);
    }
    return null;
  }

  if (typeof raw !== "string") {
    return null;
  }

  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        const sliced = JSON.parse(trimmed.slice(start, end + 1)) as unknown;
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
 * Strict runtime contract validator for the LLM's structured output.
 */
export function validateStructuredAiResponse(
  raw: unknown
): { ok: true; data: StructuredAiVibePayload } | { ok: false; error: string } {
  const obj = parseJsonFromRawLlmOutput(raw);
  if (!obj) {
    return { ok: false, error: "LLM output is not a valid JSON object" };
  }

  if (typeof obj.vibe_summary !== "string" || obj.vibe_summary.trim().length < 3) {
    return { ok: false, error: "Missing or invalid vibe_summary" };
  }

  const rawFilters = obj.filters;
  if (!rawFilters || typeof rawFilters !== "object" || Array.isArray(rawFilters)) {
    return { ok: false, error: "Missing or invalid filters object" };
  }
  const f = rawFilters as Record<string, unknown>;

  const yearMin =
    f.year_min === null || f.year_min === undefined
      ? null
      : typeof f.year_min === "number" &&
        Number.isInteger(f.year_min) &&
        f.year_min >= 1900 &&
        f.year_min <= 2035
      ? f.year_min
      : "INVALID";

  const yearMax =
    f.year_max === null || f.year_max === undefined
      ? null
      : typeof f.year_max === "number" &&
        Number.isInteger(f.year_max) &&
        f.year_max >= 1900 &&
        f.year_max <= 2035
      ? f.year_max
      : "INVALID";

  if (yearMin === "INVALID" || yearMax === "INVALID") {
    return { ok: false, error: "Invalid year_min or year_max in filters" };
  }
  if (yearMin !== null && yearMax !== null && yearMin > yearMax) {
    return { ok: false, error: "filters.year_min exceeds filters.year_max" };
  }

  if (!Array.isArray(f.genres)) {
    return { ok: false, error: "filters.genres must be an array of strings" };
  }
  const genres = f.genres
    .filter((g): g is string => typeof g === "string" && g.trim().length > 0)
    .map((g) => g.trim());

  const minRating =
    typeof f.min_rating === "number" &&
    Number.isFinite(f.min_rating) &&
    f.min_rating >= 0 &&
    f.min_rating <= 10
      ? Math.max(5.5, Math.min(8.5, f.min_rating))
      : 6.8;

  const hiddenGem = typeof f.hidden_gem === "boolean" ? f.hidden_gem : false;

  if (!Array.isArray(obj.candidates) || obj.candidates.length === 0) {
    return { ok: false, error: "candidates must be a non-empty array" };
  }

  const candidates: AiCandidate[] = [];
  for (const item of obj.candidates.slice(0, REQUIRED_CANDIDATE_COUNT)) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const c = item as Record<string, unknown>;
    if (
      typeof c.title === "string" &&
      c.title.trim().length > 0 &&
      typeof c.year === "number" &&
      Number.isInteger(c.year) &&
      c.year >= 1900 &&
      c.year <= 2035 &&
      typeof c.why === "string" &&
      c.why.trim().length > 0
    ) {
      candidates.push({
        title: c.title.trim(),
        year: c.year,
        why: c.why.trim(),
      });
    }
  }

  if (candidates.length === 0) {
    return { ok: false, error: "No valid candidates in LLM payload" };
  }

  return {
    ok: true,
    data: {
      vibe_summary: obj.vibe_summary.trim().slice(0, 160),
      filters: {
        year_min: yearMin,
        year_max: yearMax,
        genres,
        min_rating: minRating,
        hidden_gem: hiddenGem,
      },
      candidates,
    },
  };
}

/**
 * Hard post-verification gate: asserts that a TMDB-resolved movie strictly
 * honors `[year_min, year_max]` (when specified) and matches at least one
 * requested genre (when specified).
 */
export function verifyMovieAgainstFilters(
  movie: MovieRecord,
  filters: StrictDiscoveryFilters
): { ok: true } | { ok: false; reason: string } {
  if (filters.year_min !== null && movie.releaseYear < filters.year_min) {
    return {
      ok: false,
      reason: `releaseYear ${movie.releaseYear} < year_min ${filters.year_min}`,
    };
  }
  if (filters.year_max !== null && movie.releaseYear > filters.year_max) {
    return {
      ok: false,
      reason: `releaseYear ${movie.releaseYear} > year_max ${filters.year_max}`,
    };
  }

  if (filters.genres.length > 0) {
    const requiredIds = filters.genres
      .map(resolveGenreNameToTmdbId)
      .filter((id): id is number => id !== null);
    const requiredLower = new Set(filters.genres.map((g) => g.toLowerCase()));

    const hasGenreIdMatch =
      requiredIds.length > 0 &&
      movie.genreIds.some((id) => requiredIds.includes(id));
    const hasGenreNameMatch = movie.genres.some((g) =>
      requiredLower.has(g.toLowerCase())
    );

    if (!hasGenreIdMatch && !hasGenreNameMatch) {
      return {
        ok: false,
        reason: `genres [${movie.genres.join(", ")}] do not match required [${filters.genres.join(", ")}]`,
      };
    }
  }

  return { ok: true };
}

/**
 * Cleanly trims a movie's real TMDB overview at a sentence boundary under 35 words.
 * Used ONLY when a TMDB discovery backfill slot is needed after the LLM succeeded.
 * Never uses Mad-Libs templates.
 */
export function trimOverviewToPitch(overview: string, maxWords = 35): string {
  const clean = overview.replace(/\s+/g, " ").trim();
  if (!clean) return "";

  const sentences = clean.match(/[^.!?]+[.!?]+/g) ?? [clean];
  let result = "";
  let wordCount = 0;

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    const words = trimmed.split(/\s+/).filter(Boolean);
    if (wordCount === 0 && words.length > maxWords) {
      return `${words.slice(0, maxWords - 1).join(" ").replace(/[,;:\-]+$/, "")}…`;
    }
    if (wordCount + words.length <= maxWords) {
      result = result ? `${result} ${trimmed}` : trimmed;
      wordCount += words.length;
    } else {
      break;
    }
  }

  return result || clean.split(/\s+/).slice(0, maxWords).join(" ");
}

function withTimeout<T>(promise: Promise<T>, ms: number, errorCode: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(errorCode)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

async function defaultCallCloudflareAiStructured(
  userMessage: string,
  aiBinding?: AiBinding | null
): Promise<unknown> {
  const payload = {
    messages: [
      { role: "system", content: STRUCTURED_VIBE_SYSTEM_PROMPT },
      { role: "user", content: userMessage },
    ],
    max_tokens: AI_MAX_TOKENS,
    temperature: 0.25,
    response_format: { type: "json_object" },
  };

  const binding = aiBinding ?? getCloudflareAiBinding();
  if (binding) {
    return await withTimeout(
      binding.run(AI_VIBE_FAST_MODEL, payload),
      AI_TIMEOUT_MS,
      "CF_AI_TIMEOUT"
    );
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !apiToken) {
    throw new Error("CF_AI_NOT_CONFIGURED");
  }

  const res = await withTimeout(
    fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${AI_VIBE_FAST_MODEL}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }
    ),
    AI_TIMEOUT_MS,
    "CF_AI_TIMEOUT"
  );

  if (!res.ok) {
    throw new Error(`CF_AI_HTTP_${res.status}`);
  }

  return (await res.json()) as unknown;
}

function assignCardSlots(
  items: Array<{ movie: MovieRecord; why: string }>
): RecommendedMovie[] {
  const slotMeta: Array<{
    role: "primary" | "alternative";
    slotRole: "anchor" | "discovery" | "contrast";
    score: number;
  }> = [
    { role: "primary", slotRole: "anchor", score: 0.96 },
    { role: "alternative", slotRole: "discovery", score: 0.91 },
    { role: "alternative", slotRole: "contrast", score: 0.87 },
  ];

  return items.slice(0, 3).map((entry, idx) => {
    const slot = slotMeta[idx] ?? slotMeta[2];
    return {
      ...entry.movie,
      role: slot.role,
      slotRole: slot.slotRole,
      matchScore: slot.score,
      matchReason: entry.why,
    };
  });
}

function hasFranchiseCollision(
  candidate: MovieRecord,
  selected: Array<{ movie: MovieRecord; why: string }>
): boolean {
  return selected.some((existing) => isSameFranchise(existing.movie, candidate));
}

/**
 * Executes the complete deterministic AI-to-TMDB recommendation pipeline:
 * 1. Zero-token input gate (returns 400 before any external call).
 * 2. Strict structured LLM call (8 candidates) + runtime schema validation.
 *    NO silent fallback if LLM fails — logs real error & returns 502.
 * 3. Hard TMDB resolution using BOTH title & primary_release_year.
 * 4. Post-verification gate enforcing year_min/year_max, genre constraints,
 *    and franchise uniqueness (never two movies from the same franchise).
 * 5. Deterministic `/discover/movie` backfill strictly bound to `filters`
 *    (using real trimmed TMDB overview, never Mad-Libs templates) ONLY if
 *    fewer than 3 of the LLM's 8 candidates survive verification.
 */
export async function runDeterministicAiPipeline(
  rawPrompt: unknown,
  options?: {
    excludeIds?: number[];
    excludeTitles?: string[];
    region?: string;
    requestId?: string;
    deps?: AiPipelineDeps;
  }
): Promise<AiPipelineResult> {
  const requestId = options?.requestId ?? createRequestId();

  // Phase 3: Zero-Token Input Gate
  const gate = validateVibeInput(rawPrompt);
  if (!gate.ok) {
    return {
      ok: false,
      requestId,
      statusCode: 400,
      code: gate.code,
      error: gate.message,
    };
  }

  const prompt = gate.normalized;
  const excludeSet = new Set(options?.excludeIds ?? []);
  const excludeTitles = (options?.excludeTitles ?? [])
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 24);
  const region = options?.region ?? "US";
  const deps = options?.deps ?? {};

  // Warm LRU cache for fresh queries when using default live deps (0ms on repeat/example prompts)
  const canUseCache =
    excludeSet.size === 0 &&
    excludeTitles.length === 0 &&
    !deps.callLlm &&
    !deps.searchCandidate &&
    !deps.discoverFallback;
  const cacheKey = `${region}:${prompt.toLowerCase()}`;
  if (canUseCache) {
    const cached = aiPipelineCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return {
        ...cached.value,
        requestId,
      };
    }
  }

  const callLlm =
    deps.callLlm ??
    ((p: string) => defaultCallCloudflareAiStructured(p, deps.aiBinding));
  const searchCandidate = deps.searchCandidate ?? searchTmdbMovieByTitleAndYear;
  const discoverFallback =
    deps.discoverFallback ??
    ((f, opts) => discoverMoviesByStrictFilters(f, opts));
  const enrichMovies = deps.enrichMovies ?? enrichTopTmdbMovies;

  // Deterministic hard constraints parsed directly from user prompt
  const promptHardConstraints = extractHardPromptConstraints(prompt);

  const llmUserMessage =
    excludeTitles.length > 0
      ? `${prompt}\n\nDo NOT suggest any of these already-shown films: ${excludeTitles.join(", ")}.`
      : prompt;

  let llmPayload: StructuredAiVibePayload | null = null;

  try {
    const rawLlm = await callLlm(llmUserMessage, requestId);
    const validated = validateStructuredAiResponse(rawLlm);
    if (!validated.ok) {
      logStructuredError({
        requestId,
        stage: "llm_schema_validation",
        statusCode: 502,
        errorMessage: validated.error,
        meta: { prompt },
      });
      return {
        ok: false,
        requestId,
        statusCode: 502,
        code: "LLM_SCHEMA_INVALID",
        error: AI_PIPELINE_ERROR_MESSAGE,
      };
    }
    llmPayload = validated.data;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const statusMatch = msg.match(/CF_AI_HTTP_(\d{3})/);
    const statusCode =
      msg === "CF_AI_TIMEOUT"
        ? 504
        : statusMatch
        ? Number(statusMatch[1])
        : 502;
    logStructuredError({
      requestId,
      stage: "llm_call",
      statusCode,
      errorMessage: msg,
      meta: { prompt },
    });
    // Zero silent fallback: surface clean error when LLM fails at runtime
    return {
      ok: false,
      requestId,
      statusCode: 502,
      code: "LLM_UNAVAILABLE",
      error: AI_PIPELINE_ERROR_MESSAGE,
    };
  }

  // Merge strict filters: explicit user prompt decade/year bounds always take precedence
  const effectiveFilters: StrictDiscoveryFilters = {
    year_min: promptHardConstraints.year_min ?? llmPayload.filters.year_min,
    year_max: promptHardConstraints.year_max ?? llmPayload.filters.year_max,
    genres:
      llmPayload.filters.genres.length > 0
        ? llmPayload.filters.genres
        : promptHardConstraints.genres,
    min_rating: llmPayload.filters.min_rating,
    hidden_gem: llmPayload.filters.hidden_gem || promptHardConstraints.hidden_gem,
  };

  // Hard Resolution, Post-Verification Gate & Franchise Deduplication on 8 LLM Candidates
  const verified: Array<{ movie: MovieRecord; why: string }> = [];
  const seenIds = new Set<number>(excludeSet);

  const resolutions = await Promise.allSettled(
    llmPayload.candidates.map(async (candidate) => {
      const movie = await searchCandidate(
        candidate.title,
        candidate.year,
        requestId
      );
      return { candidate, movie };
    })
  );

  for (const settled of resolutions) {
    if (verified.length >= 3) break;
    if (settled.status === "rejected") {
      const msg =
        settled.reason instanceof Error
          ? settled.reason.message
          : String(settled.reason);
      logStructuredError({
        requestId,
        stage: "tmdb_candidate_resolution",
        statusCode: msg.includes("404") ? 404 : 502,
        level: "warn",
        errorMessage: msg,
      });
      continue;
    }

    const { candidate, movie } = settled.value;
    if (!movie) continue;
    if (seenIds.has(movie.id)) continue;
    if (hasFranchiseCollision(movie, verified)) continue;

    const check = verifyMovieAgainstFilters(movie, effectiveFilters);
    if (!check.ok) {
      logStructuredError({
        requestId,
        stage: "post_verification_gate_reject",
        statusCode: 422,
        level: "warn",
        errorMessage: `Discarded "${movie.title}" (${movie.releaseYear}): ${check.reason}`,
        meta: {
          candidateTitle: candidate.title,
          candidateYear: candidate.year,
          resolvedId: movie.id,
          filters: effectiveFilters,
        },
      });
      continue;
    }

    seenIds.add(movie.id);
    verified.push({ movie, why: candidate.why });
  }

  const verifiedFromAiCount = verified.length;

  // Deterministic `/discover/movie` backfill ONLY if < 3 of the 8 LLM candidates survived
  let discoveryFailed = false;
  if (verified.length < 3) {
    try {
      const discovered = await discoverFallback(effectiveFilters, {
        excludeIds: Array.from(seenIds),
        page: 1,
        requestId,
      });

      for (const movie of discovered) {
        if (verified.length >= 3) break;
        if (seenIds.has(movie.id)) continue;
        if (hasFranchiseCollision(movie, verified)) continue;

        const check = verifyMovieAgainstFilters(movie, effectiveFilters);
        if (!check.ok) continue;

        const pitch = trimOverviewToPitch(movie.overview);
        if (!pitch) continue;

        seenIds.add(movie.id);
        verified.push({ movie, why: pitch });
      }
    } catch (err) {
      discoveryFailed = true;
      const msg = err instanceof Error ? err.message : String(err);
      const statusMatch = msg.match(/TMDB_HTTP_(\d{3})/);
      const statusCode =
        msg === "TMDB_RATE_LIMIT"
          ? 429
          : msg === "TMDB_TIMEOUT"
          ? 504
          : statusMatch
          ? Number(statusMatch[1])
          : 502;
      logStructuredError({
        requestId,
        stage: "tmdb_discovery_fallback",
        statusCode,
        errorMessage: msg,
        meta: { filters: effectiveFilters },
      });
    }
  }

  const backfilledCount = verified.length - verifiedFromAiCount;

  if (verified.length === 0) {
    logStructuredError({
      requestId,
      stage: "pipeline_failed",
      statusCode: 502,
      errorMessage: `Zero verified movies returned (discoveryFailed=${discoveryFailed})`,
      meta: {
        prompt,
        discoveryFailed,
        filters: effectiveFilters,
      },
    });
    return {
      ok: false,
      requestId,
      statusCode: 502,
      code: "MATCH_FAILED",
      error: AI_PIPELINE_ERROR_MESSAGE,
    };
  }

  const slotted = assignCardSlots(verified);
  let enriched = slotted;
  try {
    enriched = await enrichMovies(slotted, region);
  } catch (err) {
    logStructuredError({
      requestId,
      stage: "tmdb_enrichment",
      statusCode: 502,
      level: "warn",
      errorMessage: err instanceof Error ? err.message : String(err),
    });
  }

  const finalResult: Extract<AiPipelineResult, { ok: true }> = {
    ok: true,
    requestId,
    model: AI_VIBE_FAST_MODEL,
    vibe_summary: llmPayload.vibe_summary,
    filters: effectiveFilters,
    recommendations: enriched,
    source: "ai+tmdb",
    verifiedFromAiCount,
    backfilledCount,
  };

  if (canUseCache) {
    if (aiPipelineCache.size >= AI_PIPELINE_CACHE_MAX) {
      const oldest = aiPipelineCache.keys().next().value;
      if (oldest) aiPipelineCache.delete(oldest);
    }
    aiPipelineCache.set(cacheKey, {
      value: finalResult,
      expiresAt: Date.now() + AI_PIPELINE_CACHE_TTL_MS,
    });
  }

  return finalResult;
}
