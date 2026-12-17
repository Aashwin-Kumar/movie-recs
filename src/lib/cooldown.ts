import type {
  ExposurePenaltyInput,
  InteractionEventRecord,
  MovieStateRecord,
} from "../types/movie.ts";
import { COOLDOWN_CONFIG, type CooldownConfig } from "./engineConfig.ts";

/**
 * Exact half-life exponential decay:
 *   d(elapsedHours; H) = 2^(-elapsedHours / H)
 *
 * At elapsedHours === H, returns exact 0.5.
 * At elapsedHours === 2*H, returns exact 0.25.
 */
export function halfLifeDecay(elapsedHours: number, halfLifeHours: number): number {
  if (halfLifeHours <= 0) return 0;
  return Math.pow(2, -Math.max(0, elapsedHours) / halfLifeHours);
}

export interface ExposureEvaluation {
  hardExclude: boolean;
  softHardCooldown: boolean;
  passivePenalty: number;
  effectiveExposures: number;
}

/**
 * Evaluates a movie's full multi-event exposure history using exact half-life decay
 * and a strictly bounded saturating passive penalty curve:
 *   P_passive = P_max * (1 - exp(-kappa * n_eff))
 *
 * Guarantees:
 * - Already watched -> hardExclude = true
 * - Explicitly rejected within rejectHardDays -> hardExclude = true
 * - Passive impressions & watchlisted saves -> bounded soft penalty (<= P_max, default 0.40)
 *   so repeated passive exposure NEVER permanently exiles a great movie.
 */
export function evaluateMovieExposure(
  state: MovieStateRecord | undefined,
  movieEvents: InteractionEventRecord[],
  nowMs: number,
  cfg: CooldownConfig = COOLDOWN_CONFIG
): ExposureEvaluation {
  if (!state) {
    return {
      hardExclude: false,
      softHardCooldown: false,
      passivePenalty: 0,
      effectiveExposures: 0,
    };
  }

  if (state.isWatched) {
    return {
      hardExclude: true,
      softHardCooldown: true,
      passivePenalty: 1,
      effectiveExposures: Infinity,
    };
  }

  if (state.isRejected && state.rejectedAt !== null) {
    const daysSinceReject = Math.max(0, (nowMs - state.rejectedAt) / 86_400_000);
    if (daysSinceReject < cfg.rejectHardDays) {
      return {
        hardExclude: true,
        softHardCooldown: true,
        passivePenalty: 1,
        effectiveExposures: Infinity,
      };
    }
  }

  let effectiveExposures = 0;

  if (movieEvents.length > 0) {
    for (const ev of movieEvents) {
      const dtHours = Math.max(0, (nowMs - ev.timestamp) / 3_600_000);
      if (ev.type === "card_displayed") {
        effectiveExposures += 0.7 * halfLifeDecay(dtHours, cfg.passiveHalfLifeHours);
      } else if (ev.type === "card_viewed_meaningful") {
        effectiveExposures +=
          1.0 * halfLifeDecay(dtHours, cfg.meaningfulViewHalfLifeHours);
      } else if (ev.type === "refresh_skip") {
        effectiveExposures +=
          1.3 * halfLifeDecay(dtHours, cfg.refreshSkipHalfLifeHours);
      } else if (ev.type === "off_vibe") {
        effectiveExposures +=
          1.6 * halfLifeDecay(dtHours, cfg.refreshSkipHalfLifeHours);
      } else if (ev.type === "watchlist_add" && state.inWatchlist) {
        effectiveExposures +=
          1.1 * halfLifeDecay(dtHours, cfg.watchlistSoftHalfLifeHours);
      } else if (ev.type === "more_like_this") {
        effectiveExposures +=
          1.0 * halfLifeDecay(dtHours, cfg.watchlistSoftHalfLifeHours);
      }
    }
  } else {
    // Fallback when event log was pruned: estimate from materialised timestamps
    if (state.lastDisplayedAt !== null) {
      const dtHours = Math.max(0, (nowMs - state.lastDisplayedAt) / 3_600_000);
      effectiveExposures +=
        Math.min(2.0, 0.7 * Math.max(1, state.displayedCount)) *
        halfLifeDecay(dtHours, cfg.passiveHalfLifeHours);
    }
    if (state.lastRefreshSkipAt !== null) {
      const dtHours = Math.max(0, (nowMs - state.lastRefreshSkipAt) / 3_600_000);
      effectiveExposures +=
        1.3 * halfLifeDecay(dtHours, cfg.refreshSkipHalfLifeHours);
    }
    if (state.inWatchlist && state.watchlistedAt !== null) {
      const dtHours = Math.max(0, (nowMs - state.watchlistedAt) / 3_600_000);
      effectiveExposures +=
        1.1 * halfLifeDecay(dtHours, cfg.watchlistSoftHalfLifeHours);
    }
  }

  const passivePenalty = Math.min(
    cfg.passivePenaltyCap,
    cfg.passivePenaltyCap * (1 - Math.exp(-cfg.saturationRate * effectiveExposures))
  );

  const mostRecentExposure = Math.max(
    state.lastDisplayedAt ?? 0,
    state.lastRefreshSkipAt ?? 0,
    state.inWatchlist ? state.watchlistedAt ?? 0 : 0
  );

  const hoursSinceRecent =
    mostRecentExposure > 0 ? (nowMs - mostRecentExposure) / 3_600_000 : Infinity;

  return {
    hardExclude: false,
    softHardCooldown: hoursSinceRecent < cfg.passiveHardCooldownHours,
    passivePenalty: Math.round(passivePenalty * 1000) / 1000,
    effectiveExposures,
  };
}

/**
 * Builds compact wire payloads (< 5 KB) from IndexedDB states & events.
 */
export function buildCompactMemoryPayload(
  states: MovieStateRecord[],
  events: InteractionEventRecord[],
  nowMs: number,
  cfg: CooldownConfig = COOLDOWN_CONFIG
): {
  hardExcludeIds: number[];
  exposurePenalties: ExposurePenaltyInput[];
} {
  const eventsByMovie = new Map<number, InteractionEventRecord[]>();
  for (const ev of events) {
    const bucket = eventsByMovie.get(ev.movieId);
    if (bucket) {
      bucket.push(ev);
    } else {
      eventsByMovie.set(ev.movieId, [ev]);
    }
  }

  const hardExcludeWithTime: Array<{ id: number; at: number }> = [];
  const activePenalties: Array<ExposurePenaltyInput & { at: number }> = [];

  for (const state of states) {
    const evalResult = evaluateMovieExposure(
      state,
      eventsByMovie.get(state.movieId) ?? [],
      nowMs,
      cfg
    );

    if (evalResult.hardExclude) {
      hardExcludeWithTime.push({
        id: state.movieId,
        at: state.watchedAt ?? state.rejectedAt ?? state.updatedAt,
      });
    } else if (evalResult.softHardCooldown || evalResult.passivePenalty >= 0.02) {
      activePenalties.push({
        movieId: state.movieId,
        softHardCooldown: evalResult.softHardCooldown,
        passivePenalty: evalResult.passivePenalty,
        at: state.updatedAt,
      });
    }
  }

  hardExcludeWithTime.sort((a, b) => b.at - a.at);
  activePenalties.sort((a, b) => b.passivePenalty - a.passivePenalty || b.at - a.at);

  return {
    hardExcludeIds: hardExcludeWithTime.slice(0, 500).map((x) => x.id),
    exposurePenalties: activePenalties.slice(0, 120).map((x) => ({
      movieId: x.movieId,
      softHardCooldown: x.softHardCooldown,
      passivePenalty: x.passivePenalty,
    })),
  };
}
