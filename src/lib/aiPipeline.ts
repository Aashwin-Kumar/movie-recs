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
import { validateAndGroundPitch } from "./pitchGrounding.ts";
import { filterMoviesForWatchingWith, type WatchingWithMode } from "./vibeMeter.ts";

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
      relaxation_notice: string | null;
    }
  | {
      ok: false;
      requestId: string;
      statusCode: 400 | 502 | 503;
      code: string;
      error: string;
    };

const AI_TIMEOUT_MS = 12000;
const AI_MAX_TOKENS = 860;
const REQUIRED_CANDIDATE_COUNT = 6;

export const TRUE_STORY_TMDB_KEYWORD_IDS = [
  9672, // based on true story
  33722, // true crime
  5565, // biography
  204152, // real life
  387501, // true story
] as const;

export const TRUE_STORY_DISCOVER_KEYWORD_IDS = [9672, 33722, 5565] as const;

export const TRUE_STORY_KEYWORD_NAMES = new Set([
  "based on true story",
  "true story",
  "true crime",
  "biography",
  "real life",
  "based on real events",
  "biopic",
]);

export const MOCKUMENTARY_HOAX_KEYWORD_IDS = new Set([
  11800, // mockumentary
  322394, // horror mockumentary
  276164, // pseudo-documentary
  365784, // faux documentary
]);

export const MOCKUMENTARY_HOAX_KEYWORD_NAMES = new Set([
  "mockumentary",
  "horror mockumentary",
  "pseudo-documentary",
  "faux documentary",
  "fake documentary",
]);

export const TRUE_STORY_PROMPT_PATTERN =
  /\b(based\s+on\s+(?:a\s+)?(?:true|real)(?:\s+(?:story|stories|events?|life|crime|crimes|cases?|incidents?|people))?|inspired\s+by\s+(?:a\s+)?(?:true|real)(?:\s+(?:story|stories|events?|life|cases?))?|true\s+stor(?:y|ies)|real[- ]life(?:\s+(?:story|stories|events?|horror|crime|crimes|cases?|people|hero(?:es)?))?|true\s+crime|real\s+events?|actually\s+happened|biopic|biopics|biographical)\b/i;

export const TRUE_STORY_OVERVIEW_PATTERN =
  /\b(based\s+on\s+(?:a\s+|the\s+)?true\s+story|true\s+story\s+of|real[- ]life\s+(?:story|events?|case|murder|haunting|exorcism|killer|crime)|inspired\s+by\s+(?:the\s+)?true\s+(?:story|events?))\b/i;

export const STRUCTURED_VIBE_SYSTEM_PROMPT = [
  "You are Film Recommender's precision movie audit engine and curator.",
  "Before outputting JSON, internally audit every candidate against ALL explicit and implicit constraints. Return ONLY a single valid JSON object (no markdown, no code fences):",
  '{"vibe_summary":string,"filters":{"year_min":number|null,"year_max":number|null,"max_runtime":number|null,"language":string|null,"genres":string[],"excluded_genres":string[],"family_friendly":boolean,"max_certification":"G"|"PG"|"PG-13"|null,"min_rating":number,"hidden_gem":boolean,"based_on_true_story":boolean},"candidates":[{"title":string,"year":number,"why":string}]}',
  "Rules:",
  "- vibe_summary: Natural sentence-case summary (<= 14 words). Never echo ALL-CAPS input, stuff 'film recommender', or use boilerplate.",
  "- filters.year_min / year_max: Exact 4-digit inclusive bounds ONLY when the user specifies a decade, year, or era ('80'/'80s'/'eighties'->1980-1989, '90'/'90s'->1990-1999). Leave null otherwise (do NOT invent year_min).",
  "- filters.max_runtime: Cap in minutes ONLY if time/short movie mentioned ('about 90 min'->95, 'under 90 min'->90, 'under two hours'->120). Otherwise null.",
  "- filters.language: ISO 639-1 code if requested (e.g. 'ko' Korean, 'hi' Hindi, 'ja' Japanese, 'fr' French, 'es' Spanish, 'en' English, or 'non-en' foreign). Never substitute English remakes for foreign originals. Otherwise null.",
  "- filters.genres & excluded_genres: Primary TMDB genres matching the prompt (e.g. heist->['Crime']). Only put negative constraints explicitly requested by the user ('no gore'/'no horror'->'Horror', 'no romance'->'Romance') in excluded_genres; leave [] otherwise.",
  "- filters.family_friendly & max_certification: Respect youngest viewer ONLY when age/kids/parents/family/rating are mentioned (kids->'PG', parents/family->'PG-13'). Leave family_friendly:false and max_certification:null otherwise.",
  "- filters.based_on_true_story: Set true ONLY when the user asks for movies based on a true story, real life, real events, true crime, or biopics; recommend ONLY films genuinely rooted in documented real-life cases or people (NEVER fictional mockumentaries or faux found-footage hoaxes like The Poughkeepsie Tapes or The Blair Witch Project).",
  `- candidates: Exactly ${REQUIRED_CANDIDATE_COUNT} real theatrical films from DIFFERENT franchises. For 'Movies like [X]', match [X]'s core tone/theme/hook and EXCLUDE [X], sequels, and remakes. Unless animation/anime/cartoons are requested, return LIVE-ACTION only. Pair exact official titles with verified release years and respect max_runtime.`,
  "- why: ONE concise line (<= 20 words) explaining strictly why it fits the user's request based on tone/constraints. Do NOT summarize the plot (overview already shows underneath), NEVER invent character names or family relationships not in the plot, and avoid cliché phrases like 'complex web of', 'gripping, intense', or 'must navigate'.",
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
  [/\b(animation|animated|anime|cartoon|cartoons|pixar|ghibli|stop-?motion|dreamworks)\b/i, "Animation"],
  [/\b(family|all ages)\b/i, "Family"],
  [/\b(fantasy|magical|mythical)\b/i, "Fantasy"],
  [/\b(adventure|quest|expedition|survival)\b/i, "Adventure"],
  [/\b(war|ww2|wwii|military|battlefield)\b/i, "War"],
  [/\b(western|westerns|cowboy|frontier)\b/i, "Western"],
  [/\b(documentary|documentaries|docu)\b/i, "Documentary"],
  [/\b(history|historical|period piece|biopic)\b/i, "History"],
];

function parseDurationExpressionToMinutes(expr: string): number | null {
  const lower = expr.trim().toLowerCase();
  if (!lower) return null;

  if (/\b(?:an?|1)\s+hour\s+and\s+(?:a\s+)?half\b/.test(lower)) {
    return 90;
  }

  // "1 hour 30 min" / "1 hr 30m" / "2 hours 15"
  const hrMinMatch = lower.match(
    /\b(\d+)\s*(?:hours?|hrs?|h)\s*(?:and\s*)?(\d+)\s*(?:minutes?|mins?|m)?\b/
  );
  if (hrMinMatch) {
    return Number(hrMinMatch[1]) * 60 + Number(hrMinMatch[2]);
  }

  // "1.5 hours" / "2 hours" / "2 hrs"
  const hrMatch = lower.match(/\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/);
  if (hrMatch) {
    return Math.round(Number(hrMatch[1]) * 60);
  }

  // "90 minutes" / "95 mins" / "90m"
  const minMatch = lower.match(/\b(\d+)\s*(?:minutes?|mins?|min|m)\b/);
  if (minMatch) {
    return Number(minMatch[1]);
  }

  return null;
}

function clampRuntimeMinutes(minutes: number, minVal = 45, maxVal = 240): number | null {
  if (!Number.isFinite(minutes)) return null;
  const rounded = Math.round(minutes);
  if (rounded < minVal || rounded > maxVal) return null;
  return rounded;
}

export function detectPromptContradiction(prompt: string): string | null {
  const lower = prompt.toLowerCase();

  // Feature-length runtime contradiction (< 45 min)
  const shortMinMatch = lower.match(/\b(?:under|below|less than|<)\s*(\d{1,2})\s*(?:min|mins|minutes?)\b/i);
  if (shortMinMatch && Number(shortMinMatch[1]) > 0 && Number(shortMinMatch[1]) < 45) {
    return `Feature films under ${shortMinMatch[1]} minutes are rare — showing the shortest close matches instead.`;
  }

  // Conflicting tone/audience combos (e.g. cozy family + slasher/gore)
  const wantsSafeFamily = /\b(cozy|cosy|wholesome|family|kids|children|all ages|g-rated)\b/i.test(lower);
  const wantsExtremeHorror = /\b(slasher|gore|gory|splatter|torture|snuff|brutal horror)\b/i.test(lower);
  if (wantsSafeFamily && wantsExtremeHorror) {
    return "Those vibes pull in opposite directions — prioritizing safer mood matches over explicit gore.";
  }

  return null;
}

/**
 * Deterministically extracts hard user constraints (decade/year bounds, runtime bounds,
 * genres, hidden_gem) from the raw prompt so the post-verification gate enforces them
 * even if the LLM omits a filter field.
 *
 * Handles: "80 comedy movies", "80s", "80's", "1980s", "eighties", and the same
 * patterns for 60s, 70s, 90s, 00s/2000s, 10s/2010s, 20s/2020s, plus runtime caps
 * like "about 90 minutes before bed", "under 90 min", "under 2 hours", "over 150 minutes".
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
  } else if (/\b(recent|modern|new\s+releases?)\b/i.test(prompt)) {
    yearMin = 2018;
  } else if (/\b(classic|old[- ]school|vintage)\b/i.test(prompt)) {
    yearMax = 1999;
  }

  // Runtime bounds extraction (normalize spelled-out numbers on a dedicated copy)
  let maxRuntime: number | null = null;
  let minRuntime: number | null = null;

  const runtimeText = prompt
    .replace(/\ban\s+hour\s+and\s+(?:a\s+)?half\b/gi, "90 minutes")
    .replace(/\ba\s+couple\s+(?:of\s+)?hours?\b/gi, "2 hours")
    .replace(/\ban\s+hour\b/gi, "1 hour")
    .replace(/\bone\s+and\s+(?:a\s+)?half\s+hours?\b/gi, "90 minutes")
    .replace(/\btwo\s+and\s+(?:a\s+)?half\s+hours?\b/gi, "150 minutes")
    .replace(/\bone\b/gi, "1")
    .replace(/\btwo\b/gi, "2")
    .replace(/\bthree\b/gi, "3")
    .replace(/\bfour\b/gi, "4")
    .replace(/\bsixty\b/gi, "60")
    .replace(/\bseventy[- ]five\b/gi, "75")
    .replace(/\beighty\b/gi, "80")
    .replace(/\bninety\b/gi, "90");

  const durationUnitPattern =
    "(?:(?:an?|1)\\s+hour\\s+and\\s+(?:a\\s+)?half|\\d+\\s*(?:hours?|hrs?|h)\\s*(?:and\\s*)?\\d+\\s*(?:minutes?|mins?|min|m)?|\\d+(?:\\.\\d+)?\\s*(?:hours?|hrs?|h)|\\d+\\s*(?:minutes?|mins?|min|m))";

  // 1. Lower-bound cues first (e.g. "over 150 minutes", "at least 2 hours")
  const lowerBoundMatch = runtimeText.match(
    new RegExp(
      `\\b(?:over|above|more\\s+than|at\\s+least|longer\\s+than)\\s+(${durationUnitPattern})\\b`,
      "i"
    )
  );
  if (lowerBoundMatch) {
    const mins = parseDurationExpressionToMinutes(lowerBoundMatch[1]);
    if (mins !== null) {
      minRuntime = clampRuntimeMinutes(mins, 45, 300);
    }
  } else {
    // 2. Strict upper-bound cues (e.g. "under 90 min", "under 2 hours", "no more than 100 minutes")
    const strictUpperMatch = runtimeText.match(
      new RegExp(
        `\\b(?:under|below|less\\s+than|max|maximum|at\\s+most|no\\s+more\\s+than|up\\s+to)\\s+(${durationUnitPattern})\\b`,
        "i"
      )
    );
    if (strictUpperMatch) {
      const mins = parseDurationExpressionToMinutes(strictUpperMatch[1]);
      if (mins !== null) {
        maxRuntime = clampRuntimeMinutes(mins, 45, 240);
      }
    } else {
      // 3. Approximate / available-time cues (e.g. "about 90 minutes before bed", "have 90 minutes", "95m")
      const approxUpperMatch = runtimeText.match(
        new RegExp(
          `(?:\\b(about|around|roughly)\\s+|~\\s*)(${durationUnitPattern})\\b`,
          "i"
        )
      );
      if (approxUpperMatch) {
        const mins = parseDurationExpressionToMinutes(approxUpperMatch[2]);
        if (mins !== null) {
          maxRuntime = clampRuntimeMinutes(mins + 5, 45, 240);
        }
      } else {
        const bareDurationMatch = runtimeText.match(
          new RegExp(`(${durationUnitPattern})`, "i")
        );
        if (bareDurationMatch) {
          const mins = parseDurationExpressionToMinutes(bareDurationMatch[1]);
          if (mins !== null) {
            maxRuntime = clampRuntimeMinutes(mins, 45, 240);
          }
        } else if (/\b(short movie|short film|quick watch|quick movie)\b/i.test(prompt)) {
          maxRuntime = 100;
        }
      }
    }
  }

const NEGATIVE_GENRE_PATTERNS: Array<[RegExp, string]> = [
  [/\b(?:no|without|not|avoid|zero|skip)\s+(?:any\s+)?(?:blood(?:y)?|gore|gory|horror|scary|slasher|jumpscares?)\b/gi, "Horror"],
  [/\b(?:no|without|not|avoid|zero|skip)\s+(?:any\s+)?(?:romance|romantic|love\s+story|love\s+stories)\b/gi, "Romance"],
  [/\b(?:no|without|not|avoid|zero|skip)\s+(?:any\s+)?(?:comedy|comedies|funny|slapstick)\b/gi, "Comedy"],
  [/\b(?:no|without|not|avoid|zero|skip)\s+(?:any\s+)?action\b/gi, "Action"],
  [/\b(?:no|without|not|avoid|zero|skip)\s+(?:any\s+)?(?:sci-?fi|science\s+fiction)\b/gi, "Science Fiction"],
  [/\b(?:no|without|not|avoid|zero|skip)\s+(?:any\s+)?(?:animation|animated|anime|cartoon|cartoons)\b/gi, "Animation"],
];

const LANGUAGE_PATTERNS: Array<[RegExp, string]> = [
  [/\b(hindi|bollywood)\b/i, "hi"],
  [/\b(korean|k-?movie|k-?cinema|south\s+korean)\b/i, "ko"],
  [/\b(japanese|j-?horror)\b/i, "ja"],
  [/\b(french)\b/i, "fr"],
  [/\b(spanish|latin\s+american)\b/i, "es"],
  [/\b(tamil|kollywood)\b/i, "ta"],
  [/\b(telugu|tollywood)\b/i, "te"],
  [/\b(malayalam|mollywood)\b/i, "ml"],
  [/\b(italian)\b/i, "it"],
  [/\b(german)\b/i, "de"],
  [/\b(chinese|mandarin|cantonese)\b/i, "zh"],
  [/\b(english[- ]only|in\s+english|english\s+language)\b/i, "en"],
  [/\b(non-?english|foreign\s+language|foreign\s+film|foreign\s+movie|subtitled|international\s+cinema)\b/i, "non-en"],
];

const GENERIC_SEED_STOPWORDS = new Set([
  "this",
  "that",
  "it",
  "those",
  "these",
  "them",
  "one",
  "something",
  "anything",
]);

const NEGATIVE_TERM_CLAUSE_PATTERN =
  /\b(?:except|excluding|exclude|other than|anything but)\s+([^.!?\n;]+)/gi;

function extractExcludedTerms(prompt: string): {
  excludedTerms: string[];
  cleanedPrompt: string;
} {
  const terms: string[] = [];
  let cleaned = prompt;

  for (const match of prompt.matchAll(NEGATIVE_TERM_CLAUSE_PATTERN)) {
    const rawClause = (match[1] ?? "").trim();
    cleaned = cleaned.replace(match[0], " ");
    const parts = rawClause
      .split(/\s*(?:,|\/|\bor\b|\band\b|&)\s*/i)
      .map((part) =>
        part
          .toLowerCase()
          .replace(/\b(?:any|all|the|movies?|films?|flicks?|shows?|starring|with|featuring)\b/gi, " ")
          .replace(/[^a-z0-9\s'-]/g, " ")
          .replace(/\s+/g, " ")
          .trim()
      )
      .filter((t) => t.length >= 3);

    for (const term of parts) {
      // Normalize simple plural "zombies" -> "zombie"
      const normalized =
        term.length >= 5 && term.endsWith("ies")
          ? `${term.slice(0, -3)}y`
          : term.length >= 5 && term.endsWith("s") && !term.endsWith("ss")
            ? term.slice(0, -1)
            : term;
      if (normalized.length >= 3 && !terms.includes(normalized)) {
        terms.push(normalized);
      }
    }
  }

  return { excludedTerms: terms.slice(0, 8), cleanedPrompt: cleaned };
}

function extractNegativeGenresAndCleanPrompt(prompt: string): {
  excludedGenres: string[];
  excludedTerms: string[];
  positivePrompt: string;
} {
  const excludedGenres: string[] = [];
  const { excludedTerms, cleanedPrompt } = extractExcludedTerms(prompt);
  let positivePrompt = cleanedPrompt;

  for (const [pattern, genreName] of NEGATIVE_GENRE_PATTERNS) {
    if (pattern.test(positivePrompt)) {
      if (!excludedGenres.includes(genreName)) {
        excludedGenres.push(genreName);
      }
      positivePrompt = positivePrompt.replace(pattern, " ");
    }
    pattern.lastIndex = 0;
  }

  return { excludedGenres, excludedTerms, positivePrompt };
}

function extractSeedTitle(prompt: string): string | null {
  const match = prompt.match(
    /\b(?:movies?|films?|something|thrillers?|comedies|dramas?|mysteries|horror)\s+(?:like|similar\s+to)\s+["']?([a-z0-9][a-z0-9\s:'&\-]{1,48}?)(?:["']|\s+(?:with|without|but|from|under|in|on|that|for|no)\b|[.,?!]|$)/i
  );
  if (!match) return null;
  const candidate = match[1].replace(/\s+/g, " ").trim();
  if (candidate.length < 2 || GENERIC_SEED_STOPWORDS.has(candidate.toLowerCase())) {
    return null;
  }
  return candidate;
}

const THEMATIC_KEYWORD_PATTERNS: Array<[RegExp, number]> = [
  [/\b(heist|heists|robbery|bank\s+job|caper)\b/i, 10051],
  [/\b(time\s+travel)\b/i, 4379],
  [/\b(time\s+loop)\b/i, 10854],
  [/\b(revenge)\b/i, 9748],
  [/\b(martial\s+arts|kung\s+fu)\b/i, 779],
  [/\b(prison\s+break|prison\s+escape)\b/i, 378],
  [/\b(survival)\b/i, 10349],
  [/\b(road\s+trip)\b/i, 7312],
  [/\b(haunted\s+house)\b/i, 3358],
];

  const { excludedGenres, excludedTerms, positivePrompt } =
    extractNegativeGenresAndCleanPrompt(prompt);

  const genres: string[] = [];
  for (const [re, genreName] of GENRE_KEYWORDS) {
    if (re.test(positivePrompt) && !genres.includes(genreName) && !excludedGenres.includes(genreName)) {
      genres.push(genreName);
    }
  }

  const keywordIds: number[] = [];
  for (const [re, kwId] of THEMATIC_KEYWORD_PATTERNS) {
    if (re.test(positivePrompt) && !keywordIds.includes(kwId)) {
      keywordIds.push(kwId);
    }
  }

  const basedOnTrueStory = TRUE_STORY_PROMPT_PATTERN.test(positivePrompt);
  if (basedOnTrueStory) {
    const isPureTrueCrime =
      /\btrue\s+crime\b/i.test(positivePrompt) &&
      !/\b(based\s+on|inspired\s+by|true\s+stor|real[- ]life|real\s+events?|actually\s+happened|biopic|biographical)\b/i.test(
        positivePrompt
      );
    const trueStoryIds = isPureTrueCrime
      ? [33722, 9672]
      : [...TRUE_STORY_DISCOVER_KEYWORD_IDS];
    for (const kwId of trueStoryIds) {
      if (!keywordIds.includes(kwId)) {
        keywordIds.push(kwId);
      }
    }
  }

  let language: string | null = null;
  for (const [re, code] of LANGUAGE_PATTERNS) {
    if (re.test(prompt)) {
      language = code;
      break;
    }
  }

  let familyFriendly = false;
  let maxCertification: "G" | "PG" | "PG-13" | null = null;

  if (
    /\b(kids|children|child|8-?year-?old|7-?year-?old|6-?year-?old|under\s+10|g-?rated|pg\s+only|u\s+rated|family-?friendly\s+for\s+kids)\b/i.test(
      prompt
    )
  ) {
    familyFriendly = true;
    maxCertification = /\bg-?rated\b/i.test(prompt) ? "G" : "PG";
  } else if (
    /\b(with\s+(?:my\s+)?parents|with\s+(?:the\s+)?family|family\s+night|family-?friendly|mixed[- ]age|all\s+ages|pg-?13|ua\s+rated|clean\s+movie|no\s+nudity|no\s+sex|safe\s+for\s+parents)\b/i.test(
      prompt
    )
  ) {
    familyFriendly = true;
    maxCertification = "PG-13";
  }

  const seedTitle = extractSeedTitle(prompt);

  const hiddenGem = /\b(hidden gem|underrated|obscure|under the radar|indie|lesser-?known)\b/i.test(
    prompt
  );
  const explicitNoAnimation =
    excludedGenres.includes("Animation") ||
    /\b(live[- ]action|no animation|not animated)\b/i.test(prompt);
  const mentionsAnimatedHeavySubject =
    /\b(yeti|abominable|bigfoot|sasquatch|dragon|dragons|dinosaur|dinosaurs|fairy tale|monster|monsters|talking animals?)\b/i.test(
      positivePrompt
    );
  const wantsAnimation =
    !explicitNoAnimation &&
    (genres.includes("Animation") || mentionsAnimatedHeavySubject);

  return {
    year_min: yearMin,
    year_max: yearMax,
    genres,
    min_rating: 6.8,
    hidden_gem: hiddenGem,
    max_runtime: maxRuntime,
    min_runtime: minRuntime,
    exclude_animation: !wantsAnimation,
    language,
    excluded_genres: excludedGenres,
    family_friendly: familyFriendly,
    max_certification: maxCertification,
    seed_title: seedTitle,
    keyword_ids: keywordIds,
    based_on_true_story: basedOnTrueStory,
    excluded_terms: excludedTerms,
  };
}

const SPECIFIC_SUBJECT_CHECKS: ReadonlyArray<{
  promptPattern: RegExp;
  label: string;
  matchPattern: RegExp;
}> = [
  { promptPattern: /\byeti\b/i, label: "yeti", matchPattern: /\b(yeti|abominable|migoo|bigfoot|sasquatch)\b/i },
  { promptPattern: /\b(bigfoot|sasquatch)\b/i, label: "Bigfoot", matchPattern: /\b(bigfoot|sasquatch|yeti)\b/i },
  { promptPattern: /\bsharks?\b/i, label: "shark", matchPattern: /\bsharks?\b/i },
  { promptPattern: /\bsubmarines?\b/i, label: "submarine", matchPattern: /\b(submarines?|u-boat)\b/i },
  { promptPattern: /\bvampires?\b/i, label: "vampire", matchPattern: /\bvampires?\b/i },
  { promptPattern: /\bwerewol(?:f|ves)\b/i, label: "werewolf", matchPattern: /\b(werewol(?:f|ves)|lycan)\b/i },
  { promptPattern: /\bdinosaurs?\b/i, label: "dinosaur", matchPattern: /\b(dinosaurs?|jurassic|t-rex)\b/i },
  { promptPattern: /\bchess\b/i, label: "chess", matchPattern: /\bchess\b/i },
];

export function detectSubjectMismatchNotice(
  prompt: string,
  movies: MovieRecord[]
): string | null {
  if (!prompt || movies.length === 0) return null;
  for (const subject of SPECIFIC_SUBJECT_CHECKS) {
    if (!subject.promptPattern.test(prompt)) continue;
    const anyMatches = movies.some((m) => {
      const hay = `${m.title} ${m.overview || ""} ${(m.keywords ?? []).join(" ")}`;
      return subject.matchPattern.test(hay);
    });
    if (!anyMatches) {
      return `No exact "${subject.label}" movie matched all active filters — showing the closest atmosphere picks instead.`;
    }
  }
  return null;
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

  const maxRuntime =
    typeof f.max_runtime === "number" &&
    Number.isFinite(f.max_runtime) &&
    f.max_runtime >= 45 &&
    f.max_runtime <= 300
      ? Math.round(f.max_runtime)
      : null;

  const minRuntime =
    typeof f.min_runtime === "number" &&
    Number.isFinite(f.min_runtime) &&
    f.min_runtime >= 45 &&
    f.min_runtime <= 300
      ? Math.round(f.min_runtime)
      : null;

  const language =
    typeof f.language === "string" &&
    (/^[a-z]{2}$/i.test(f.language.trim()) || f.language.trim().toLowerCase() === "non-en")
      ? f.language.trim().toLowerCase()
      : null;

  const excludedGenres = Array.isArray(f.excluded_genres)
    ? f.excluded_genres
        .filter((g): g is string => typeof g === "string" && g.trim().length > 0)
        .map((g) => g.trim())
    : [];

  const familyFriendly = typeof f.family_friendly === "boolean" ? f.family_friendly : false;

  const rawCert =
    typeof f.max_certification === "string" ? f.max_certification.trim().toUpperCase() : "";
  const maxCertification: "G" | "PG" | "PG-13" | null =
    rawCert === "G" || rawCert === "PG" || rawCert === "PG-13" ? rawCert : null;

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
        max_runtime: maxRuntime,
        min_runtime: minRuntime,
        language,
        excluded_genres: excludedGenres,
        family_friendly: familyFriendly,
        max_certification: maxCertification,
        based_on_true_story:
          typeof f.based_on_true_story === "boolean"
            ? f.based_on_true_story
            : false,
      },
      candidates,
    },
  };
}

const ADULT_CERTIFICATIONS = new Set([
  "R",
  "NC-17",
  "18",
  "18A",
  "A",
  "TV-MA",
  "X",
  "MA15+",
  "16",
]);

const TEEN_OR_HIGHER_CERTIFICATIONS = new Set([
  "PG-13",
  "12A",
  "12",
  "15",
  "UA",
  "U/A",
  "M",
  "14A",
]);

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Hard post-verification gate: asserts that a TMDB-resolved movie strictly
 * honors `[year_min, year_max]`, genre constraints, negative exclusions,
 * language, seed exclusion, runtime limits, and age certifications.
 */
export function verifyMovieAgainstFilters(
  movie: MovieRecord,
  filters: StrictDiscoveryFilters,
  options?: { checkRuntime?: boolean; checkDetails?: boolean }
): { ok: true } | { ok: false; reason: string } {
  const shouldCheckDetails =
    options?.checkDetails !== undefined
      ? options.checkDetails
      : options?.checkRuntime !== false;

  if (filters.seed_title) {
    const seedNorm = normalizeTitleKey(filters.seed_title);
    const titleNorm = normalizeTitleKey(movie.title);
    if (
      seedNorm.length >= 2 &&
      (titleNorm === seedNorm || titleNorm.startsWith(`${seedNorm} `))
    ) {
      return {
        ok: false,
        reason: `seed movie or sequel "${movie.title}" excluded for "like ${filters.seed_title}"`,
      };
    }
  }

  if (
    filters.exclude_animation === true &&
    (movie.genreIds.includes(16) ||
      movie.genres.some((g) => g.toLowerCase() === "animation"))
  ) {
    return {
      ok: false,
      reason: "animated film excluded (live-action requested)",
    };
  }

  if (filters.excluded_terms && filters.excluded_terms.length > 0) {
    const searchable = [
      movie.title,
      movie.overview,
      ...(movie.keywords ?? []),
      movie.director ?? "",
      ...(movie.cast ?? []).map((c) => `${c.name} ${c.character ?? ""}`),
    ]
      .join(" ")
      .toLowerCase();

    for (const term of filters.excluded_terms) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escaped}`, "i").test(searchable)) {
        return {
          ok: false,
          reason: `excluded constraint "${term}" matched "${movie.title}"`,
        };
      }
    }
  }
  if (filters.excluded_genres && filters.excluded_genres.length > 0) {
    const excludedIds = filters.excluded_genres
      .map(resolveGenreNameToTmdbId)
      .filter((id): id is number => id !== null);
    const excludedLower = new Set(
      filters.excluded_genres.map((g) => g.toLowerCase())
    );
    const hitId = excludedIds.some((id) => movie.genreIds.includes(id));
    const hitName = movie.genres.some((g) => excludedLower.has(g.toLowerCase()));
    if (hitId || hitName) {
      return {
        ok: false,
        reason: `excluded genre matched in [${movie.genres.join(", ")}]`,
      };
    }
  }

  if (filters.language) {
    const movieLang = movie.language.toLowerCase();
    if (filters.language === "non-en" && movieLang === "en") {
      return {
        ok: false,
        reason: "English film excluded (non-English requested)",
      };
    }
    if (filters.language !== "non-en" && movieLang !== filters.language) {
      return {
        ok: false,
        reason: `language "${movieLang}" != required "${filters.language}"`,
      };
    }
  }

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

  if (shouldCheckDetails) {
    // Age Barrier & Group Viewing check
    const cert = movie.certification?.trim().toUpperCase() ?? null;
    if (filters.max_certification === "G") {
      if (
        cert &&
        (ADULT_CERTIFICATIONS.has(cert) ||
          TEEN_OR_HIGHER_CERTIFICATIONS.has(cert) ||
          cert === "PG")
      ) {
        return {
          ok: false,
          reason: `certification "${cert}" exceeds G limit`,
        };
      }
      if (
        movie.genreIds.includes(27) &&
        !filters.genres.some((g) => g.toLowerCase() === "horror")
      ) {
        return {
          ok: false,
          reason: "horror genre excluded for G audience",
        };
      }
    } else if (filters.max_certification === "PG") {
      if (
        cert &&
        (ADULT_CERTIFICATIONS.has(cert) || TEEN_OR_HIGHER_CERTIFICATIONS.has(cert))
      ) {
        return {
          ok: false,
          reason: `certification "${cert}" exceeds PG kid-friendly limit`,
        };
      }
      if (
        movie.genreIds.includes(27) &&
        !filters.genres.some((g) => g.toLowerCase() === "horror")
      ) {
        return {
          ok: false,
          reason: "horror genre excluded for PG kid-friendly audience",
        };
      }
    } else if (filters.max_certification === "PG-13" || filters.family_friendly === true) {
      if (cert && ADULT_CERTIFICATIONS.has(cert)) {
        return {
          ok: false,
          reason: `certification "${cert}" exceeds PG-13 / family-safe limit`,
        };
      }
    }

    if (typeof filters.max_runtime === "number" && filters.max_runtime > 0) {
      if (movie.runtime === null) {
        return {
          ok: false,
          reason: `runtime unknown while max_runtime ${filters.max_runtime}m is required`,
        };
      }
      if (movie.runtime > filters.max_runtime) {
        return {
          ok: false,
          reason: `runtime ${movie.runtime}m > max_runtime ${filters.max_runtime}m`,
        };
      }
    }

    if (typeof filters.min_runtime === "number" && filters.min_runtime > 0) {
      if (movie.runtime !== null && movie.runtime < filters.min_runtime) {
        return {
          ok: false,
          reason: `runtime ${movie.runtime}m < min_runtime ${filters.min_runtime}m`,
        };
      }
    }

    if (filters.based_on_true_story === true) {
      const trueStoryIdSet = new Set<number>(TRUE_STORY_TMDB_KEYWORD_IDS);
      const hasVerifiedTrueStoryKeyword =
        (movie.keywordIds ?? []).some((id) => trueStoryIdSet.has(id)) ||
        (movie.keywords ?? []).some((k) =>
          TRUE_STORY_KEYWORD_NAMES.has(k.toLowerCase())
        );

      const isMockumentaryHoax =
        (movie.keywordIds ?? []).some((id) =>
          MOCKUMENTARY_HOAX_KEYWORD_IDS.has(id)
        ) ||
        (movie.keywords ?? []).some((k) =>
          MOCKUMENTARY_HOAX_KEYWORD_NAMES.has(k.toLowerCase())
        );

      if (isMockumentaryHoax && !hasVerifiedTrueStoryKeyword) {
        return {
          ok: false,
          reason:
            "fictional mockumentary/faux-documentary excluded for based-on-true-story request",
        };
      }

      const hasExplicitOverviewClaim = TRUE_STORY_OVERVIEW_PATTERN.test(
        movie.overview || ""
      );

      if (!hasVerifiedTrueStoryKeyword && !hasExplicitOverviewClaim) {
        return {
          ok: false,
          reason: "missing verified true-story/biography metadata on TMDB",
        };
      }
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
    preferenceHints?: string[];
    region?: string;
    watchingWith?: WatchingWithMode;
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
  const preferenceHints = (options?.preferenceHints ?? [])
    .filter((h): h is string => typeof h === "string" && h.trim().length > 0)
    .map((h) => h.trim().slice(0, 120))
    .slice(0, 3);
  const region = options?.region ?? "US";
  const watchingWith: WatchingWithMode = options?.watchingWith ?? "solo";
  const deps = options?.deps ?? {};

  // Warm LRU cache for fresh queries when using default live deps and no learned taste hints
  const canUseCache =
    excludeSet.size === 0 &&
    excludeTitles.length === 0 &&
    preferenceHints.length === 0 &&
    watchingWith === "solo" &&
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

  const llmParts = [prompt];
  if (excludeTitles.length > 0) {
    llmParts.push(
      `Do NOT suggest any of these already-shown films: ${excludeTitles.join(", ")}.`
    );
  }
  if (preferenceHints.length > 0) {
    llmParts.push(`Learned user taste hints: ${preferenceHints.join(" ")}`);
  }
  const llmUserMessage = llmParts.join("\n\n");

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

  // Authoritative narrowing constraints MUST come strictly from the user prompt so the 8B LLM
  // cannot hallucinate unrequested year_min, max_certification, excluded_genres, or extra genres.
  const excludeAnimation = promptHardConstraints.exclude_animation ?? true;
  const promptExcluded = promptHardConstraints.excluded_genres ?? [];
  const excludedLower = new Set(promptExcluded.map((g) => g.toLowerCase()));

  const baseGenres =
    promptHardConstraints.genres.length > 0
      ? promptHardConstraints.genres
      : llmPayload.filters.genres;
  const filteredGenres = baseGenres.filter((g) => {
    if (excludeAnimation && resolveGenreNameToTmdbId(g) === 16) return false;
    if (excludedLower.has(g.toLowerCase())) return false;
    return true;
  });

  const isFamilyWatching =
    Boolean(promptHardConstraints.family_friendly) || watchingWith === "family";
  const effectiveMaxCert =
    watchingWith === "family"
      ? (promptHardConstraints.max_certification ?? "PG-13")
      : (promptHardConstraints.max_certification ?? null);

  const effectiveFilters: StrictDiscoveryFilters = {
    year_min: promptHardConstraints.year_min,
    year_max: promptHardConstraints.year_max,
    genres:
      filteredGenres.length > 0 ? filteredGenres : promptHardConstraints.genres,
    min_rating: Math.max(6.5, llmPayload.filters.min_rating),
    hidden_gem: llmPayload.filters.hidden_gem || promptHardConstraints.hidden_gem,
    max_runtime: promptHardConstraints.max_runtime ?? null,
    min_runtime: promptHardConstraints.min_runtime ?? null,
    exclude_animation: excludeAnimation,
    language: promptHardConstraints.language ?? null,
    excluded_genres: promptExcluded,
    family_friendly: isFamilyWatching,
    max_certification: effectiveMaxCert,
    seed_title: promptHardConstraints.seed_title ?? null,
    keyword_ids: promptHardConstraints.keyword_ids ?? [],
    based_on_true_story: Boolean(promptHardConstraints.based_on_true_story),
    excluded_terms: promptHardConstraints.excluded_terms ?? [],
  };

  const needsDetailHydration =
    (typeof effectiveFilters.max_runtime === "number" && effectiveFilters.max_runtime > 0) ||
    (typeof effectiveFilters.min_runtime === "number" && effectiveFilters.min_runtime > 0) ||
    Boolean(effectiveFilters.family_friendly) ||
    Boolean(effectiveFilters.max_certification) ||
    Boolean(effectiveFilters.based_on_true_story);

  // Track which movies have already had full TMDB detail enrichment so we don't enrich twice
  const hydratedIds = new Set<number>();

  async function hydrateBatchForDetails(
    items: Array<{ movie: MovieRecord; why: string; candidateTitle?: string; candidateYear?: number }>
  ): Promise<Array<{ movie: MovieRecord; why: string; candidateTitle?: string; candidateYear?: number }>> {
    if (!needsDetailHydration || items.length === 0) return items;
    const asRecommended: RecommendedMovie[] = items.map((entry) => ({
      ...entry.movie,
      role: "alternative",
      slotRole: "anchor",
      matchScore: 0.9,
      matchReason: entry.why,
    }));
    try {
      const enrichedBatch = await enrichMovies(asRecommended, region);
      return items.map((entry, idx) => {
        const hydrated = enrichedBatch[idx] ?? asRecommended[idx];
        hydratedIds.add(hydrated.id);
        return {
          ...entry,
          movie: hydrated,
        };
      });
    } catch (err) {
      logStructuredError({
        requestId,
        stage: "tmdb_detail_hydration",
        statusCode: 502,
        level: "warn",
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      return items;
    }
  }

  // Hard Resolution, Post-Verification Gate & Franchise Deduplication on LLM Candidates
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

  const yearGenrePassingCandidates: Array<{
    movie: MovieRecord;
    why: string;
    candidateTitle: string;
    candidateYear: number;
  }> = [];

  for (const settled of resolutions) {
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

    // Pre-check structural constraints BEFORE spending detail calls on hydration
    const preCheck = verifyMovieAgainstFilters(movie, effectiveFilters, {
      checkDetails: false,
    });
    if (!preCheck.ok) {
      logStructuredError({
        requestId,
        stage: "post_verification_gate_reject",
        statusCode: 422,
        level: "warn",
        errorMessage: `Discarded "${movie.title}" (${movie.releaseYear}): ${preCheck.reason}`,
        meta: {
          candidateTitle: candidate.title,
          candidateYear: candidate.year,
          resolvedId: movie.id,
          filters: effectiveFilters,
        },
      });
      continue;
    }

    yearGenrePassingCandidates.push({
      movie,
      why: candidate.why,
      candidateTitle: candidate.title,
      candidateYear: candidate.year,
    });
  }

  const hydratedCandidates = await hydrateBatchForDetails(yearGenrePassingCandidates);

  for (const entry of hydratedCandidates) {
    if (verified.length >= 3) break;
    const { movie, why, candidateTitle, candidateYear } = entry;
    if (seenIds.has(movie.id)) continue;
    if (hasFranchiseCollision(movie, verified)) continue;

    const fullCheck = verifyMovieAgainstFilters(movie, effectiveFilters, {
      checkDetails: true,
    });
    if (!fullCheck.ok) {
      logStructuredError({
        requestId,
        stage: "post_verification_gate_reject",
        statusCode: 422,
        level: "warn",
        errorMessage: `Discarded "${movie.title}" (${movie.releaseYear}): ${fullCheck.reason}`,
        meta: {
          candidateTitle,
          candidateYear,
          resolvedId: movie.id,
          filters: effectiveFilters,
        },
      });
      continue;
    }

    seenIds.add(movie.id);
    verified.push({ movie, why });
  }

  const verifiedFromAiCount = verified.length;

  async function runDiscoverWithFilters(
    discoverFilters: StrictDiscoveryFilters
  ): Promise<void> {
    const discovered = await discoverFallback(discoverFilters, {
      excludeIds: Array.from(seenIds),
      page: 1,
      requestId,
    });

    const backfillCandidates: Array<{ movie: MovieRecord; why: string }> = [];
    for (const movie of discovered) {
      if (seenIds.has(movie.id)) continue;
      const preCheck = verifyMovieAgainstFilters(movie, discoverFilters, {
        checkDetails: false,
      });
      if (!preCheck.ok) continue;

      const pitch = trimOverviewToPitch(movie.overview);
      if (!pitch) continue;

      backfillCandidates.push({ movie, why: pitch });
      if (backfillCandidates.length >= 8) break;
    }

    const hydratedBackfill = await hydrateBatchForDetails(backfillCandidates);

    for (const entry of hydratedBackfill) {
      if (verified.length >= 3) break;
      const { movie, why } = entry;
      if (seenIds.has(movie.id)) continue;
      if (hasFranchiseCollision(movie, verified)) continue;

      const fullCheck = verifyMovieAgainstFilters(movie, discoverFilters, {
        checkDetails: true,
      });
      if (!fullCheck.ok) continue;

      seenIds.add(movie.id);
      verified.push({ movie, why });
    }
  }

  // Deterministic `/discover/movie` backfill ONLY if < 3 of the LLM candidates survived
  let discoveryFailed = false;
  let relaxationNotice: string | null = null;
  if (verified.length < 3) {
    try {
      await runDiscoverWithFilters(effectiveFilters);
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

  // Dead-end self-correction: if 0 verified movies exist (and TMDB didn't hard-error),
  // perform one controlled relaxation while NEVER relaxing age safety, excluded_genres, or seed_title.
  if (verified.length === 0 && !discoveryFailed) {
    const relaxedFilters: StrictDiscoveryFilters = {
      ...effectiveFilters,
      min_rating: 5.5,
      hidden_gem: false,
    };
    const relaxedParts: string[] = [];

    if (effectiveFilters.based_on_true_story) {
      const trueStoryOnlyIds = (effectiveFilters.keyword_ids ?? []).filter((id) =>
        (TRUE_STORY_DISCOVER_KEYWORD_IDS as readonly number[]).includes(id)
      );
      relaxedFilters.keyword_ids =
        trueStoryOnlyIds.length > 0
          ? trueStoryOnlyIds
          : [...TRUE_STORY_DISCOVER_KEYWORD_IDS];
    } else if (
      effectiveFilters.keyword_ids &&
      effectiveFilters.keyword_ids.length > 0
    ) {
      relaxedFilters.keyword_ids = [];
      relaxedParts.push("narrow subgenre keyword eased");
    }

    if (
      typeof effectiveFilters.max_runtime === "number" &&
      effectiveFilters.max_runtime > 0
    ) {
      relaxedFilters.max_runtime = Math.min(240, effectiveFilters.max_runtime + 20);
      relaxedParts.push(`runtime cap widened to ${relaxedFilters.max_runtime}m`);
    } else if (
      effectiveFilters.year_min !== null ||
      effectiveFilters.year_max !== null
    ) {
      relaxedFilters.year_min =
        effectiveFilters.year_min !== null
          ? Math.max(1950, effectiveFilters.year_min - 10)
          : null;
      relaxedFilters.year_max =
        effectiveFilters.year_max !== null
          ? Math.min(2030, effectiveFilters.year_max + 10)
          : null;
      relaxedParts.push("release window widened");
    } else if (relaxedParts.length === 0) {
      relaxedParts.push("rating floor eased");
    }

    try {
      await runDiscoverWithFilters(relaxedFilters);
      if (verified.length > 0) {
        relaxationNotice = `No film matched every strict rule together (${relaxedParts.join(", ")}), so these are the closest safe matches.`;
      } else if (effectiveFilters.based_on_true_story) {
        await runDiscoverWithFilters({
          ...relaxedFilters,
          based_on_true_story: false,
          keyword_ids: [],
        });
        if (verified.length > 0) {
          relaxationNotice =
            "No film matched strict true-story metadata with every filter, so these are the closest related matches.";
        }
      }
    } catch {
      // Fall through to structured error if relaxed query also fails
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

  const contradictionWarning = detectPromptContradiction(prompt);

  const slotted = assignCardSlots(verified);
  let enriched = slotted;
  const unhydrated = slotted.filter((m) => !hydratedIds.has(m.id));
  if (unhydrated.length > 0) {
    try {
      const newlyEnriched = await enrichMovies(unhydrated, region);
      const enrichedMap = new Map(newlyEnriched.map((m) => [m.id, m]));
      enriched = slotted.map((m) => enrichedMap.get(m.id) ?? m);
    } catch (err) {
      logStructuredError({
        requestId,
        stage: "tmdb_enrichment",
        statusCode: 502,
        level: "warn",
        errorMessage: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Respect room-safety filtering after enrichment & ground every pitch without clichés/hallucinations
  const roomSafe = filterMoviesForWatchingWith(enriched, watchingWith, {
    allowHorror: effectiveFilters.genres.some((g) => g.toLowerCase() === "horror"),
  });
  const finalMovies = roomSafe.length > 0 ? roomSafe : enriched;
  const usedPitches: string[] = [];
  const groundedMovies: RecommendedMovie[] = finalMovies.map((movie, idx) => {
    const groundedPitch = validateAndGroundPitch({
      rawPitch: movie.matchReason,
      movie,
      prompt,
      filters: effectiveFilters,
      slotIndex: idx,
      usedPitches,
    });
    usedPitches.push(groundedPitch);
    return {
      ...movie,
      role: idx === 0 ? ("primary" as const) : ("alternative" as const),
      matchReason: groundedPitch,
    };
  });

  const subjectMismatchWarning = detectSubjectMismatchNotice(prompt, finalMovies);
  const combinedNotice =
    [contradictionWarning, subjectMismatchWarning, relaxationNotice]
      .filter((part): part is string => Boolean(part && part.trim().length > 0))
      .join(" ") || null;

  const finalResult: Extract<AiPipelineResult, { ok: true }> = {
    ok: true,
    requestId,
    model: AI_VIBE_FAST_MODEL,
    vibe_summary: llmPayload.vibe_summary,
    filters: effectiveFilters,
    recommendations: groundedMovies,
    source: "ai+tmdb",
    verifiedFromAiCount,
    backfilledCount,
    relaxation_notice: combinedNotice,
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
