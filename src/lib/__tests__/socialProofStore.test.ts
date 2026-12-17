import assert from "node:assert/strict";
import test from "node:test";
import {
  getLiveSocialProofStats,
  recordSocialProofSignal,
  resetInMemorySocialProofStore,
  type D1DatabaseLike,
} from "../socialProofStore.ts";

test("SocialProofStore (memory fallback): deduplicates per session per day and aggregates rolling windows", async () => {
  resetInMemorySocialProofStore();

  const day25Ago = new Date(Date.UTC(2026, 11, 1, 12, 0, 0));
  const day4Ago = new Date(Date.UTC(2026, 11, 13, 12, 0, 0));
  const today = new Date(Date.UTC(2026, 11, 17, 18, 0, 0));

  // Same session twice on the same day -> second is deduplicated
  const r1 = await recordSocialProofSignal({
    tmdbId: 396535,
    action: "locked_in",
    sessionId: "sess-alpha",
    now: today,
    db: null,
  });
  const r2 = await recordSocialProofSignal({
    tmdbId: 396535,
    action: "locked_in",
    sessionId: "sess-alpha",
    now: today,
    db: null,
  });
  assert.deepEqual(r1, { recorded: true, deduplicated: false, source: "memory" });
  assert.deepEqual(r2, { recorded: false, deduplicated: true, source: "memory" });

  // Distinct session on today increments locked_in_24h
  await recordSocialProofSignal({
    tmdbId: 396535,
    action: "locked_in",
    sessionId: "sess-beta",
    now: today,
    db: null,
  });

  // 4 days ago: counts for saved_7d, NOT for locked_in_24h
  await recordSocialProofSignal({
    tmdbId: 396535,
    action: "locked_in",
    sessionId: "sess-old-lock",
    now: day4Ago,
    db: null,
  });
  await recordSocialProofSignal({
    tmdbId: 396535,
    action: "saved",
    sessionId: "sess-save-4d",
    now: day4Ago,
    db: null,
  });

  // 16 days ago: counts for 30d feedback, NOT saved_7d
  await recordSocialProofSignal({
    tmdbId: 396535,
    action: "spot_on",
    sessionId: "sess-fb-16d",
    now: day25Ago,
    db: null,
  });
  await recordSocialProofSignal({
    tmdbId: 396535,
    action: "saved",
    sessionId: "sess-save-16d",
    now: day25Ago,
    db: null,
  });

  const { stats, source } = await getLiveSocialProofStats([396535], {
    now: today,
    db: null,
  });

  assert.equal(source, "memory");
  assert.deepEqual(stats[396535], {
    lockedIn24h: 2,
    saved7d: 1,
    spotOnCount: 1,
    missCount: 0,
  });
});

test("SocialProofStore (mock D1): executes parameterized SQL and gracefully handles D1 errors", async () => {
  const dedupSeen = new Set<string>();
  const rows: Array<{
    tmdb_id: number;
    bucket_date: string;
    locked_in_count: number;
    saved_count: number;
    spot_on_count: number;
    miss_count: number;
  }> = [];

  const mockDb: D1DatabaseLike = {
    prepare(query: string) {
      let bound: unknown[] = [];
      const stmt = {
        bind(...values: unknown[]) {
          bound = values;
          return stmt;
        },
        async first<T>() {
          return null as T | null;
        },
        async all<T>() {
          if (query.includes("FROM movie_social_daily")) {
            return { results: rows as unknown as T[] };
          }
          return { results: [] };
        },
        async run() {
          if (query.includes("INSERT OR IGNORE INTO social_proof_dedup")) {
            const key = String(bound[0]);
            const isNew = !dedupSeen.has(key);
            dedupSeen.add(key);
            return { success: true, meta: { changes: isNew ? 1 : 0 } };
          }
          if (query.includes("INSERT INTO movie_social_daily")) {
            const tmdbId = Number(bound[0]);
            const bucketDate = String(bound[1]);
            rows.push({
              tmdb_id: tmdbId,
              bucket_date: bucketDate,
              locked_in_count: query.includes("locked_in_count") ? 1 : 0,
              saved_count: query.includes("saved_count") ? 1 : 0,
              spot_on_count: query.includes("spot_on_count") ? 1 : 0,
              miss_count: query.includes("miss_count") ? 1 : 0,
            });
            return { success: true, meta: { changes: 1 } };
          }
          return { success: true, meta: { changes: 0 } };
        },
      };
      return stmt;
    },
  };

  const today = new Date(Date.UTC(2026, 11, 17, 18, 0, 0));
  const d1 = await recordSocialProofSignal({
    tmdbId: 546554,
    action: "spot_on",
    sessionId: "sess-d1",
    now: today,
    db: mockDb,
  });
  assert.deepEqual(d1, { recorded: true, deduplicated: false, source: "d1" });

  const d2 = await recordSocialProofSignal({
    tmdbId: 546554,
    action: "spot_on",
    sessionId: "sess-d1",
    now: today,
    db: mockDb,
  });
  assert.deepEqual(d2, { recorded: false, deduplicated: true, source: "d1" });

  const fetched = await getLiveSocialProofStats([546554], {
    now: today,
    db: mockDb,
  });
  assert.equal(fetched.source, "d1");
  assert.equal(fetched.stats[546554]?.spotOnCount, 1);

  // Broken D1 falls back to in-memory cleanly without throwing
  const failingDb: D1DatabaseLike = {
    prepare() {
      throw new Error("D1_UNAVAILABLE");
    },
  };
  resetInMemorySocialProofStore();
  const fallbackWrite = await recordSocialProofSignal({
    tmdbId: 122906,
    action: "saved",
    sessionId: "sess-fallback",
    now: today,
    db: failingDb,
  });
  assert.equal(fallbackWrite.source, "memory");
  assert.equal(fallbackWrite.recorded, true);
});
