export type MoodId =
  | "funny"
  | "feel-good"
  | "mind-bending"
  | "emotional"
  | "suspenseful"
  | "action"
  | "relaxing"
  | "adventurous"
  | "horror"
  | "romantic"
  | "crime"
  | "mystery";

export type OccasionId = "alone" | "partner" | "friends" | "family";

export type DiscoveryMode = "popular" | "balanced" | "hidden-gems";

export type RuntimePreference = "any" | "short" | "standard" | "epic";

export type ReleasePeriod = "any" | "recent" | "2010s" | "2000s" | "classic";

export type ContentFormat = "movies" | "animation" | "all";

export interface WatchProvider {
  id: number;
  name: string;
  logoUrl: string;
}

export interface BackdropMovie {
  id: number;
  title: string;
  releaseYear: number;
  backdropUrl: string;
  posterUrl: string | null;
  label: "Trending" | "Popular" | "Recent";
}

export interface CastMember {
  name: string;
  character?: string;
}

export interface MovieRecord {
  id: number;
  title: string;
  releaseYear: number;
  genres: string[];
  genreIds: number[];
  runtime: number | null;
  language: string;
  overview: string;
  posterUrl: string | null;
  backdropUrl?: string | null;
  /** Live TMDB vote average (0-10). Null when live rating data is unavailable — never fabricated. */
  rating: number | null;
  voteCount: number | null;
  popularity: number | null;
  trailerUrl: string | null;
  watchProviders?: WatchProvider[];
  watchLink?: string | null;
  /** Optional TMDB franchise collection ID (populated passively on detail enrichment or curated data) */
  collectionId?: number | null;
  /** Optional TMDB keyword tags (populated passively on detail enrichment) */
  keywords?: string[];
  /** Optional TMDB keyword IDs (populated passively on detail enrichment) */
  keywordIds?: number[];
  /** Verified regional age certification (e.g. PG, PG-13, 12A). Null/undefined when unknown — never fabricated. */
  certification?: string | null;
  /** Top-billed cast members (populated passively on detail enrichment) */
  cast?: CastMember[];
  /** Director name (populated passively on detail enrichment) */
  director?: string | null;
  /** Official film tagline (populated passively on detail enrichment) */
  tagline?: string | null;
  /** Retrieval origin for evidence explanations & evaluation */
  retrievalSource?: "discover" | "keywords" | "related" | "curated";
  moods?: MoodId[];
  occasions?: OccasionId[];
  discoveryTier?: DiscoveryMode;
  source: "tmdb" | "curated";
}

export interface MoreLikeAnchor {
  id: number;
  title: string;
  genreIds: number[];
  genres: string[];
  language: string;
  releaseYear: number;
  moods?: MoodId[];
}

export interface PersonalInterests {
  likedGenreIds: number[];
  likedMoods: MoodId[];
}

export interface ExposurePenaltyInput {
  movieId: number;
  softHardCooldown: boolean;
  passivePenalty: number;
}

export interface TasteFeatureInput {
  key: string;
  weight: number;
}

export interface RetrievalCursorState {
  nextPage: number;
  strategyIndex: number;
  totalPagesKnown: number;
}

export interface RelatedSeedMovie {
  id: number;
  title: string;
  genreIds: number[];
}

export interface ServerAppliedFilters {
  runtime?: boolean;
  language?: boolean;
  releasePeriod?: boolean;
  familyCertification?: boolean;
}

export interface RecommendationPreferences {
  mood: MoodId;
  occasion: OccasionId;
  discoveryMode: DiscoveryMode;
  format?: ContentFormat;
  genre: string; // "" means any
  language: string; // "" means any
  runtime: RuntimePreference;
  releasePeriod: ReleasePeriod;
}

export interface RecommendationRequest extends RecommendationPreferences {
  excludeIds: number[];
  previouslyShownIds?: number[];
  moreLikeMovie?: MoreLikeAnchor | null;
  personalInterests?: PersonalInterests;
  seed?: number;
  region?: string;
  /** v2 compact memory fields */
  exposurePenalties?: ExposurePenaltyInput[];
  tasteVector?: TasteFeatureInput[];
  sessionNegativeFeatures?: string[];
  cursor?: RetrievalCursorState | null;
  relatedSeedMovie?: RelatedSeedMovie | null;
  serverAppliedFilters?: ServerAppliedFilters;
  noveltyBias?: number;
}

export interface ScoreTrace {
  mood: number;
  quality: number;
  occasion: number;
  discovery: number;
  softFilters: number;
  intentScore: number;
  personalTaste: number;
  tasteWeightApplied: number;
  sessionDriftPenalty: number;
  relevanceScore: number;
  passivePenalty: number;
  noveltyBonus: number;
  finalScore: number;
  topTasteFeature: string | null;
  retrievalSource: "discover" | "keywords" | "related" | "curated";
}

export interface RecommendedMovie extends MovieRecord {
  role: "primary" | "alternative";
  slotRole?: "anchor" | "contrast" | "discovery";
  matchScore: number;
  matchReason: string;
  scoreTrace?: ScoreTrace;
}

export interface RecommendationResponse {
  recommendations: RecommendedMovie[];
  source: "tmdb" | "curated";
  relaxationNotice: string | null;
  apiNotice: string | null;
  totalCandidates: number;
  nextCursor?: RetrievalCursorState;
  rankingMs?: number;
}

export interface SavedMovieSummary {
  id: number;
  title: string;
  releaseYear: number;
  posterUrl: string | null;
  genres: string[];
  savedAt: number;
}

export interface LocalUserState {
  watched: SavedMovieSummary[];
  rejected: SavedMovieSummary[];
  watchlist: SavedMovieSummary[];
  likedGenreIds: number[];
  likedMoods: MoodId[];
  lastPreferences?: Partial<RecommendationPreferences>;
}

// ---------------------------------------------------------------------------
// IndexedDB v2 Persistent Memory Schema (Append-only Event Log + Materialised State)
// ---------------------------------------------------------------------------

export type InteractionEventType =
  | "card_displayed"
  | "card_viewed_meaningful"
  | "trailer_click"
  | "stream_provider_click"
  | "watchlist_add"
  | "watchlist_remove"
  | "more_like_this"
  | "refresh_skip"
  | "not_interested"
  | "not_interested_undo"
  | "already_watched"
  | "already_watched_undo"
  | "spot_on"
  | "off_vibe";

export interface InteractionEventRecord {
  eventId: string;
  movieId: number;
  sessionId: string;
  type: InteractionEventType;
  timestamp: number;
  context: {
    mood: MoodId;
    occasion: OccasionId;
    discoveryMode: DiscoveryMode;
    slotRole?: "anchor" | "contrast" | "discovery";
    reason?: string;
  };
}

export interface MovieStateRecord {
  movieId: number;
  title: string;
  releaseYear: number;
  posterUrl: string | null;
  genreIds: number[];
  genres: string[];
  language: string;
  runtime: number | null;
  collectionId: number | null;

  displayedCount: number;
  meaningfulViewCount: number;
  firstDisplayedAt: number | null;
  lastDisplayedAt: number | null;
  lastMeaningfulViewAt: number | null;

  trailerClickCount: number;
  lastTrailerClickAt: number | null;
  moreLikeThisCount: number;
  lastMoreLikeThisAt: number | null;
  refreshSkipCount: number;
  lastRefreshSkipAt: number | null;
  spotOnCount?: number;
  lastSpotOnAt?: number | null;

  inWatchlist: boolean;
  watchlistedAt: number | null;
  isWatched: boolean;
  watchedAt: number | null;
  isRejected: boolean;
  rejectedAt: number | null;

  updatedAt: number;
}

export interface TasteAffinityRecord {
  key: string;
  rawWeight: number;
  positiveCount: number;
  negativeCount: number;
  updatedAt: number;
}

export interface RetrievalCursorRecord extends RetrievalCursorState {
  signature: string;
  updatedAt: number;
}

export interface SessionSummaryRecord {
  sessionId: string;
  startedAt: number;
  preferences: RecommendationPreferences;
  displayedMovieIds: number[];
  positiveMovieIds: number[];
  skippedMovieIds: number[];
}
