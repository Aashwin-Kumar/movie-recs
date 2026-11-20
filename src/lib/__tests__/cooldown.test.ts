import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildCompactMemoryPayload,
  evaluateMovieExposure,
  halfLifeDecay,
} from "../cooldown.ts";
import { COOLDOWN_CONFIG } from "../engineConfig.ts";
import type {
  InteractionEventRecord,
  MovieStateRecord,
} from "../../types/movie.ts";

function makeState(overrides: Partial<MovieStateRecord> = {}): MovieStateRecord {
  return {
    movieId: 100,
    title: "Test Film",
    releaseYear: 2021,
    posterUrl: null,
    genreIds: [27],
    genres: ["Horror"],
    language: "en",
    runtime: 100,
    collectionId: null,
    displayedCount: 1,
    meaningfulViewCount: 0,
    firstDisplayedAt: 0,
    lastDisplayedAt: 0,
    lastMeaningfulViewAt: null,
    trailerClickCount: 0,
    lastTrailerClickAt: null,
    moreLikeThisCount: 0,
    lastMoreLikeThisAt: null,
    refreshSkipCount: 0,
    lastRefreshSkipAt: null,
    inWatchlist: false,
    watchlistedAt: null,
    isWatched: false,
    watchedAt: null,
    isRejected: false,
    rejectedAt: null,
    updatedAt: 0,
    ...overrides,
  };
}

describe("Exact Half-Life Cooldown Mathematics", () => {
  it("computes exact half-life decay points (0.5 at H, 0.25 at 2H, 0.125 at 3H)", () => {
    const H = 168; // 7 days
    assert.equal(halfLifeDecay(0, H), 1);
    assert.ok(Math.abs(halfLifeDecay(H, H) - 0.5) < 1e-9);
    assert.ok(Math.abs(halfLifeDecay(2 * H, H) - 0.25) < 1e-9);
    assert.ok(Math.abs(halfLifeDecay(3 * H, H) - 0.125) < 1e-9);
  });

  it("caps passive exposure suppression strictly at passivePenaltyCap (0.40)", () => {
    const now = 1_700_000_000_000;
    const state = makeState({ displayedCount: 25, lastDisplayedAt: now - 1000 });
    const manyEvents: InteractionEventRecord[] = Array.from(
      { length: 25 },
      (_, idx) => ({
        eventId: `ev-${idx}`,
        movieId: 100,
        sessionId: "s1",
        type: "card_displayed",
        timestamp: now - idx * 3600_000,
        context: { mood: "horror", occasion: "alone", discoveryMode: "hidden-gems" },
      })
    );

    const res = evaluateMovieExposure(state, manyEvents, now, COOLDOWN_CONFIG);
    assert.equal(res.hardExclude, false);
    assert.ok(
      res.passivePenalty <= COOLDOWN_CONFIG.passivePenaltyCap,
      `Expected <= ${COOLDOWN_CONFIG.passivePenaltyCap}, got ${res.passivePenalty}`
    );
  });

  it("applies 48h softHardCooldown on Monday->Wednesday passive exposure, then decays cleanly over 30 days", () => {
    const day0 = 1_700_000_000_000;
    const ev: InteractionEventRecord = {
      eventId: "e1",
      movieId: 100,
      sessionId: "s1",
      type: "card_displayed",
      timestamp: day0,
      context: { mood: "horror", occasion: "alone", discoveryMode: "hidden-gems" },
    };
    const state = makeState({ lastDisplayedAt: day0 });

    const after24h = evaluateMovieExposure(state, [ev], day0 + 24 * 3600_000);
    assert.equal(after24h.softHardCooldown, true);
    assert.ok(after24h.passivePenalty > 0.15);

    const after30d = evaluateMovieExposure(state, [ev], day0 + 30 * 86_400_000);
    assert.equal(after30d.softHardCooldown, false);
    assert.ok(after30d.passivePenalty < 0.03);
  });

  it("hard-excludes watched permanently and rejected for rejectHardDays without misclassifying watchlist", () => {
    const now = 1_700_000_000_000;
    const watched = makeState({ movieId: 1, isWatched: true, watchedAt: now - 400 * 86_400_000 });
    const rejected = makeState({ movieId: 2, isRejected: true, rejectedAt: now - 10 * 86_400_000 });
    const saved = makeState({ movieId: 3, inWatchlist: true, watchlistedAt: now - 3600_000, lastDisplayedAt: now - 3600_000 });

    const payload = buildCompactMemoryPayload([watched, rejected, saved], [], now);
    assert.ok(payload.hardExcludeIds.includes(1));
    assert.ok(payload.hardExcludeIds.includes(2));
    assert.ok(!payload.hardExcludeIds.includes(3), "Watchlisted movie must NEVER be hard-excluded as disliked");
  });
});
