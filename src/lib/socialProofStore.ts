import type { LiveMovieSocialStats } from "./socialProof.ts";

export type SocialSignalAction = "locked_in" | "saved" | "spot_on" | "missed";

export const VALID_SOCIAL_SIGNAL_ACTIONS = new Set<SocialSignalAction>([
  "locked_in",
  "saved",
  "spot_on",
  "missed",
]);

export interface D1PreparedStatementLike {
  bind: (...values: unknown[]) => D1PreparedStatementLike;
  first: <T = Record<string, unknown>>(colName?: string) => Promise<T | null>;
  all: <T = Record<string, unknown>>() => Promise<{ results?: T[] }>;
  run: () => Promise<{ success?: boolean; meta?: { changes?: number } }>;
}

export interface D1DatabaseLike {
  prepare: (query: string) => D1PreparedStatementLike;
}

const MAX_MEMORY_MOVIE_BUCKETS = 500;
const MAX_MEMORY_DEDUP_KEYS = 2000;
const MAX_IDS_PER_QUERY = 12;

interface DailyBucketCounts {
  lockedIn: number;
  saved: number;
  spotOn: number;
  missed: number;
}

const inMemoryDailyBuckets = new Map<string, DailyBucketCounts>();
const inMemoryDedupKeys = new Map<string, number>();

export function resetInMemorySocialProofStore(): void {
  inMemoryDailyBuckets.clear();
  inMemoryDedupKeys.clear();
}

export function getCloudflareD1Binding(): D1DatabaseLike | null {
  try {
    const g = globalThis as Record<PropertyKey, unknown>;
    const cfCtx = g[Symbol.for("__cloudflare-context__")] as
      | {
          env?: {
            DB?: D1DatabaseLike;
            filmrecommender_social?: D1DatabaseLike;
          };
        }
      | undefined;
    const candidate = cfCtx?.env?.DB ?? cfCtx?.env?.filmrecommender_social;
    if (candidate && typeof candidate.prepare === "function") {
      return candidate;
    }
  } catch {
    // Non-Cloudflare runtime
  }
  return null;
}

export function hashSessionIdentifier(raw: string): string {
  const normalized = raw.trim().slice(0, 128) || "anonymous";
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function toUtcBucketDate(now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function shiftUtcDaysDate(now: Date, deltaDays: number): string {
  const shifted = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + deltaDays)
  );
  return toUtcBucketDate(shifted);
}

function actionColumnName(
  action: SocialSignalAction
): "locked_in_count" | "saved_count" | "spot_on_count" | "miss_count" {
  switch (action) {
    case "locked_in":
      return "locked_in_count";
    case "saved":
      return "saved_count";
    case "spot_on":
      return "spot_on_count";
    case "missed":
      return "miss_count";
  }
}

function pruneMemoryDedupIfNeeded(nowMs: number): void {
  if (inMemoryDedupKeys.size < MAX_MEMORY_DEDUP_KEYS) return;
  for (const [k, exp] of inMemoryDedupKeys.entries()) {
    if (exp <= nowMs || inMemoryDedupKeys.size >= MAX_MEMORY_DEDUP_KEYS) {
      inMemoryDedupKeys.delete(k);
    }
  }
}

function pruneMemoryBucketsIfNeeded(): void {
  if (inMemoryDailyBuckets.size < MAX_MEMORY_MOVIE_BUCKETS) return;
  const firstKey = inMemoryDailyBuckets.keys().next().value;
  if (typeof firstKey === "string") {
    inMemoryDailyBuckets.delete(firstKey);
  }
}

function recordInMemory(
  tmdbId: number,
  action: SocialSignalAction,
  dedupKey: string,
  bucketDate: string,
  nowMs: number
): { recorded: boolean; deduplicated: boolean } {
  const existingExp = inMemoryDedupKeys.get(dedupKey);
  if (existingExp !== undefined && existingExp > nowMs) {
    return { recorded: false, deduplicated: true };
  }

  pruneMemoryDedupIfNeeded(nowMs);
  inMemoryDedupKeys.set(dedupKey, nowMs + 48 * 3600 * 1000);

  pruneMemoryBucketsIfNeeded();
  const bucketKey = `${tmdbId}:${bucketDate}`;
  const current = inMemoryDailyBuckets.get(bucketKey) ?? {
    lockedIn: 0,
    saved: 0,
    spotOn: 0,
    missed: 0,
  };

  if (action === "locked_in") current.lockedIn += 1;
  else if (action === "saved") current.saved += 1;
  else if (action === "spot_on") current.spotOn += 1;
  else if (action === "missed") current.missed += 1;

  inMemoryDailyBuckets.set(bucketKey, current);
  return { recorded: true, deduplicated: false };
}

export async function recordSocialProofSignal(input: {
  tmdbId: number;
  action: SocialSignalAction;
  sessionId: string;
  now?: Date;
  db?: D1DatabaseLike | null;
}): Promise<{ recorded: boolean; deduplicated: boolean; source: "d1" | "memory" }> {
  const tmdbId = Math.floor(input.tmdbId);
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
    return { recorded: false, deduplicated: false, source: "memory" };
  }
  if (!VALID_SOCIAL_SIGNAL_ACTIONS.has(input.action)) {
    return { recorded: false, deduplicated: false, source: "memory" };
  }

  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const bucketDate = toUtcBucketDate(now);
  const sessionHash = hashSessionIdentifier(input.sessionId);
  const dedupKey = `${sessionHash}:${tmdbId}:${input.action}:${bucketDate}`;
  const db = input.db !== undefined ? input.db : getCloudflareD1Binding();

  if (db) {
    try {
      const expiresAt = nowMs + 48 * 3600 * 1000;
      const dedupRes = await db
        .prepare(
          "INSERT OR IGNORE INTO social_proof_dedup (dedup_key, expires_at) VALUES (?, ?)"
        )
        .bind(dedupKey, expiresAt)
        .run();

      const changes = dedupRes?.meta?.changes ?? 1;
      if (changes === 0) {
        return { recorded: false, deduplicated: true, source: "d1" };
      }

      const col = actionColumnName(input.action);
      await db
        .prepare(
          `INSERT INTO movie_social_daily (tmdb_id, bucket_date, ${col}, updated_at)
           VALUES (?, ?, 1, ?)
           ON CONFLICT(tmdb_id, bucket_date)
           DO UPDATE SET ${col} = ${col} + 1, updated_at = excluded.updated_at`
        )
        .bind(tmdbId, bucketDate, nowMs)
        .run();

      return { recorded: true, deduplicated: false, source: "d1" };
    } catch {
      // Fall through cleanly to in-memory fallback if D1 isn't bound or migrated yet
    }
  }

  const mem = recordInMemory(tmdbId, input.action, dedupKey, bucketDate, nowMs);
  return { ...mem, source: "memory" };
}

export async function getLiveSocialProofStats(
  tmdbIds: number[],
  opts?: { now?: Date; db?: D1DatabaseLike | null }
): Promise<{ stats: Record<number, LiveMovieSocialStats>; source: "d1" | "memory" }> {
  const uniqueIds = Array.from(
    new Set(
      tmdbIds.filter(
        (id) => typeof id === "number" && Number.isInteger(id) && id > 0
      )
    )
  ).slice(0, MAX_IDS_PER_QUERY);

  const stats: Record<number, LiveMovieSocialStats> = {};
  if (uniqueIds.length === 0) {
    return { stats, source: "memory" };
  }

  const now = opts?.now ?? new Date();
  const min24hDate = shiftUtcDaysDate(now, -1); // today + yesterday (UTC)
  const min7dDate = shiftUtcDaysDate(now, -6);
  const min30dDate = shiftUtcDaysDate(now, -29);
  const maxDate = toUtcBucketDate(now);

  for (const id of uniqueIds) {
    stats[id] = { lockedIn24h: 0, saved7d: 0, spotOnCount: 0, missCount: 0 };
  }

  const db = opts?.db !== undefined ? opts.db : getCloudflareD1Binding();
  if (db) {
    try {
      const placeholders = uniqueIds.map(() => "?").join(", ");
      const query = `
        SELECT tmdb_id, bucket_date, locked_in_count, saved_count, spot_on_count, miss_count
        FROM movie_social_daily
        WHERE tmdb_id IN (${placeholders}) AND bucket_date >= ? AND bucket_date <= ?
      `;
      const res = await db
        .prepare(query)
        .bind(...uniqueIds, min30dDate, maxDate)
        .all<{
          tmdb_id: number;
          bucket_date: string;
          locked_in_count: number;
          saved_count: number;
          spot_on_count: number;
          miss_count: number;
        }>();

      for (const row of res.results ?? []) {
        const entry = stats[row.tmdb_id];
        if (!entry) continue;
        if (row.bucket_date >= min24hDate) {
          entry.lockedIn24h = (entry.lockedIn24h ?? 0) + (row.locked_in_count ?? 0);
        }
        if (row.bucket_date >= min7dDate) {
          entry.saved7d = (entry.saved7d ?? 0) + (row.saved_count ?? 0);
        }
        entry.spotOnCount = (entry.spotOnCount ?? 0) + (row.spot_on_count ?? 0);
        entry.missCount = (entry.missCount ?? 0) + (row.miss_count ?? 0);
      }

      return { stats, source: "d1" };
    } catch {
      // Fall back safely to in-memory buckets
    }
  }

  const idSet = new Set(uniqueIds);
  for (const [key, counts] of inMemoryDailyBuckets.entries()) {
    const colon = key.indexOf(":");
    if (colon <= 0) continue;
    const tmdbId = Number(key.slice(0, colon));
    const bucketDate = key.slice(colon + 1);
    if (!idSet.has(tmdbId)) continue;
    if (bucketDate < min30dDate || bucketDate > maxDate) continue;

    const entry = stats[tmdbId];
    if (bucketDate >= min24hDate) {
      entry.lockedIn24h = (entry.lockedIn24h ?? 0) + counts.lockedIn;
    }
    if (bucketDate >= min7dDate) {
      entry.saved7d = (entry.saved7d ?? 0) + counts.saved;
    }
    entry.spotOnCount = (entry.spotOnCount ?? 0) + counts.spotOn;
    entry.missCount = (entry.missCount ?? 0) + counts.missed;
  }

  return { stats, source: "memory" };
}
