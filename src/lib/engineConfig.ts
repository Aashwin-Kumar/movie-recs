/**
 * Centralised configurable experimental defaults and per-phase rollback flags
 * for the FilmRecommender v2 recommendation engine.
 *
 * Treat all numeric thresholds as configurable experimental starting values,
 * not permanent rules.
 */

export interface CooldownConfig {
  /** Soft hard-cooldown applied to passive impressions ONLY when eligible pool >= minPoolForSoftHardCooldown */
  passiveHardCooldownHours: number;
  minPoolForSoftHardCooldown: number;
  /** Exact half-life (in hours) for passive viewport displays (>= 50% visible) */
  passiveHalfLifeHours: number;
  /** Exact half-life (in hours) for meaningful views (>= 2.5s continuous visibility) */
  meaningfulViewHalfLifeHours: number;
  /** Exact half-life (in hours) for cards explicitly skipped via "Find Another Movie" */
  refreshSkipHalfLifeHours: number;
  /** Exact half-life (in hours) for movies sitting in Watchlist (never treated as disliked) */
  watchlistSoftHalfLifeHours: number;
  /** Strict upper bound on passive exposure penalty so novelty NEVER overrides relevance */
  passivePenaltyCap: number;
  /** Saturation curve rate kappa for P = P_max * (1 - exp(-kappa * n_eff)) */
  saturationRate: number;
  /** Days an explicitly rejected ("Not Interested") movie stays hard-excluded */
  rejectHardDays: number;
}

export const COOLDOWN_CONFIG: CooldownConfig = {
  passiveHardCooldownHours: 48,
  minPoolForSoftHardCooldown: 8,
  passiveHalfLifeHours: 7 * 24, // 7 days
  meaningfulViewHalfLifeHours: 10 * 24, // 10 days
  refreshSkipHalfLifeHours: 14 * 24, // 14 days
  watchlistSoftHalfLifeHours: 14 * 24, // 14 days
  passivePenaltyCap: 0.4,
  saturationRate: 0.85,
  rejectHardDays: 180,
};

export interface IntentWeights {
  mood: number;
  quality: number;
  occasion: number;
  discovery: number;
  softFilters: number;
}

export const DEFAULT_INTENT_WEIGHTS: IntentWeights = {
  mood: 0.36,
  quality: 0.2,
  occasion: 0.16,
  discovery: 0.16,
  softFilters: 0.12,
};

export const TASTE_CONFIG = {
  /** Maximum weight long-term taste can contribute — strictly supportive, never overrides session intent */
  maxWeight: 0.15,
  /** Minimum mood relevance required before long-term taste boost applies */
  minMoodRelevanceGate: 0.55,
  /** Half-life (in days) for long-term taste affinity decay */
  halfLifeDays: 45,
  /** Smooth tanh scaling denominator */
  tanhScale: 2.5,
  /** Maximum temporary penalty applied to current-session skipped/rejected traits */
  maxSessionDriftPenalty: 0.18,
} as const;

export const QUALITY_FLOORS = {
  minMoodRelevance: 0.45,
  minQualityGeneral: 0.55,
  minQualityHiddenGems: 0.65,
  slot2MinRelevanceRatio: 0.85,
  slot2MinRelevanceAbs: 0.6,
  slot2MinQuality: 0.58,
  slot3MinRelevanceRatio: 0.78,
  slot3MinRelevanceAbs: 0.58,
  slot3MinQuality: 0.62,
} as const;

export const MMR_CONFIG = {
  slot2Lambda: 0.74,
  slot3Lambda: 0.62,
  /** Minimum pool size required to enforce strict relevance floors & franchise collision drops */
  minPoolForStrictGuards: 6,
} as const;

export const NOVELTY_CONFIG = {
  hiddenGemsBonus: 0.08,
  balancedBonus: 0.03,
  popularBonus: 0.0,
  minQualityGate: 0.65,
  minMoodGate: 0.6,
} as const;

export const FAMILY_CERTIFICATION_BY_REGION: Record<
  string,
  { country: string; maxCertification: string }
> = {
  US: { country: "US", maxCertification: "PG-13" },
  CA: { country: "CA", maxCertification: "PG" },
  GB: { country: "GB", maxCertification: "12A" },
  AU: { country: "AU", maxCertification: "PG" },
  IN: { country: "IN", maxCertification: "UA" },
  DE: { country: "DE", maxCertification: "12" },
  FR: { country: "FR", maxCertification: "12" },
};

export const ENGINE_FEATURE_FLAGS = {
  /** Phase 1: IndexedDB v2 memory + bounded half-life cooldowns + deep pagination */
  ENABLE_MEMORY_V2: true,
  /** Phase 2: Multi-source candidate fusion (Discover + Keywords + Related Seed) */
  ENABLE_MULTI_SOURCE: true,
  /** Phase 2: Role-assigned quality-gated MMR & 3-tier franchise guard */
  ENABLE_MMR_SLATE: true,
  /** Phase 3: Supportive long-term taste profile & session drift */
  ENABLE_TASTE_PROFILING: true,
  /** Phase 3: Evidence-trace movie-specific explanations */
  ENABLE_EVIDENCE_EXPLANATIONS: true,
  /** Phase 4: Deferred until sufficient feedback volume & offline validation */
  ENABLE_BANDIT_EXPLORATION: false,
} as const;
