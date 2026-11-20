import type { MovieRecord } from "../types/movie.ts";

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "being", "but", "by",
  "for", "from", "had", "has", "have", "he", "her", "him", "his", "in",
  "into", "is", "it", "its", "of", "on", "one", "or", "out", "she", "that",
  "the", "their", "them", "they", "this", "to", "two", "up", "was", "were",
  "when", "where", "which", "while", "who", "will", "with", "after", "before",
  "about", "over", "under", "must", "finds", "find", "young", "man", "woman",
  "life", "world", "story", "film", "movie", "new", "year", "years", "back",
]);

const LEADING_ARTICLE_RE = /^(the|a|an)\s+/i;

const SEQUEL_SUFFIX_RE =
  /(?:\s*[:\-–—]\s+.+|\s+(?:part|chapter|vol\.?|volume|episode|book)\s+(?:\d+|[ivx]+|\w+)|\s+(?:[2-9]|1\d|ii|iii|iv|v|vi|vii|viii|ix|x))$/i;

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9:\-\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractFranchiseStem(title: string): {
  stem: string;
  hasSequelMarker: boolean;
} {
  const normalized = normalizeTitle(title);
  const stripped = normalized.replace(SEQUEL_SUFFIX_RE, "").trim();
  const hasSequelMarker = stripped !== normalized && stripped.length > 0;
  const stem = stripped.replace(LEADING_ARTICLE_RE, "").trim();
  return { stem, hasSequelMarker };
}

function jaccard<T>(a: Set<T>, b: Set<T>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function extractContentTokens(movie: MovieRecord): Set<string> {
  const words = `${movie.overview} ${(movie.keywords ?? []).join(" ")}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w));

  const tokens = new Set<string>(words);
  // Add overview bigrams for sharper plot/theme similarity (e.g., "time loop", "serial killer")
  for (let i = 0; i < words.length - 1; i++) {
    tokens.add(`${words[i]}_${words[i + 1]}`);
  }
  return tokens;
}

/**
 * 3-Tier Franchise / Collection Collision Detector:
 * - Tier 1 (Exact): Matching non-null TMDB `collectionId`
 * - Tier 2 (High-precision fallback): Requires BOTH sequel-stem match (never matching
 *   short unrelated prefixes like "Up" vs "Up in the Air" or "The Night House" vs "The Night Clerk")
 *   AND genre overlap >= 0.50 AND same original language.
 */
export function isSameFranchise(a: MovieRecord, b: MovieRecord): boolean {
  if (a.id === b.id) return true;

  // Tier 1: Authoritative TMDB collection ID when available
  if (
    typeof a.collectionId === "number" &&
    typeof b.collectionId === "number" &&
    a.collectionId > 0 &&
    a.collectionId === b.collectionId
  ) {
    return true;
  }

  // Tier 2: High-precision multi-signal sequel heuristic
  if (a.language !== b.language) return false;

  const genreOverlap = jaccard(new Set(a.genreIds), new Set(b.genreIds));
  if (genreOverlap < 0.5) return false;

  const infoA = extractFranchiseStem(a.title);
  const infoB = extractFranchiseStem(b.title);

  if (!infoA.stem || !infoB.stem) return false;

  // At least one title must carry a genuine sequel/subtitle marker (": ...", "2", "Part II", etc.)
  if (!infoA.hasSequelMarker && !infoB.hasSequelMarker) {
    return false;
  }

  if (infoA.stem !== infoB.stem) {
    return false;
  }

  // Guard against ultra-short ambiguous stems (e.g., "Up" vs "Up: ...")
  const stemWords = infoA.stem.split(/\s+/).filter(Boolean);
  const isDistinctiveStem = infoA.stem.length >= 4 && (stemWords.length >= 2 || infoA.stem.length >= 4);
  if (!isDistinctiveStem) return false;

  // Require at least one movie's full normalized title (minus leading article) to match the stem
  // OR both to carry sequel markers (e.g., "Avengers: Endgame" & "Avengers: Infinity War",
  // "Dune" & "Dune: Part Two", "Toy Story 4" & "Toy Story 5")
  const normA = normalizeTitle(a.title).replace(LEADING_ARTICLE_RE, "").trim();
  const normB = normalizeTitle(b.title).replace(LEADING_ARTICLE_RE, "").trim();

  return (
    (infoA.hasSequelMarker && infoB.hasSequelMarker) ||
    normA === infoB.stem ||
    normB === infoA.stem
  );
}

/**
 * Pairwise similarity Sim(a, b) in [0, 1] for MMR slate diversification.
 * Returns 1.0 immediately on franchise collision so MMR avoids duplicate franchises.
 */
export function pairwiseSimilarity(
  a: MovieRecord,
  b: MovieRecord,
  tokenCache?: Map<number, Set<string>>
): number {
  if (isSameFranchise(a, b)) return 1.0;

  const genreSim = jaccard(new Set(a.genreIds), new Set(b.genreIds));

  const getTokens = (m: MovieRecord): Set<string> => {
    if (!tokenCache) return extractContentTokens(m);
    let cached = tokenCache.get(m.id);
    if (!cached) {
      cached = extractContentTokens(m);
      tokenCache.set(m.id, cached);
    }
    return cached;
  };

  const tokenSim = jaccard(getTokens(a), getTokens(b));
  const sameDecade =
    Math.floor(a.releaseYear / 10) === Math.floor(b.releaseYear / 10) ? 1 : 0;
  const sameLang = a.language === b.language ? 1 : 0;

  return Math.min(
    0.98,
    0.4 * genreSim + 0.3 * tokenSim + 0.15 * sameDecade + 0.15 * sameLang
  );
}

/**
 * Computes Intra-List Distance (ILD@k) in [0, 1] for evaluation.
 * Higher values indicate more diverse slates.
 */
export function computeIntraListDistance(movies: MovieRecord[]): number {
  if (movies.length < 2) return 0;
  const cache = new Map<number, Set<string>>();
  let sumDist = 0;
  let pairs = 0;
  for (let i = 0; i < movies.length; i++) {
    for (let j = i + 1; j < movies.length; j++) {
      sumDist += 1 - pairwiseSimilarity(movies[i], movies[j], cache);
      pairs++;
    }
  }
  return pairs === 0 ? 0 : Math.round((sumDist / pairs) * 1000) / 1000;
}
