import type {
  ExposurePenaltyInput,
  InteractionEventRecord,
  InteractionEventType,
  LocalUserState,
  MoodId,
  MovieRecord,
  MovieStateRecord,
  OccasionId,
  DiscoveryMode,
  RecommendationPreferences,
  RelatedSeedMovie,
  RetrievalCursorRecord,
  RetrievalCursorState,
  SavedMovieSummary,
  SessionSummaryRecord,
  TasteAffinityRecord,
  TasteFeatureInput,
} from "../types/movie.ts";
import { buildCompactMemoryPayload, halfLifeDecay } from "./cooldown.ts";
import type { AiMissReason } from "./aiFeedback.ts";
import {
  NOVELTY_PREF_KEY,
  computeFeedbackFeatureDeltas,
  computeNoveltyBiasFromWeight,
  extractMovieFeatureKeys,
  type SpotOnReason,
} from "./feedbackSignals.ts";
import { TASTE_CONFIG } from "./engineConfig.ts";
import {
  EMPTY_USER_STATE,
  loadUserState,
  saveUserState,
} from "./storage.ts";
import { getMoodById } from "./taxonomy.ts";

const DB_NAME = "movie_recs_memory_db";
const DB_VERSION = 2;
const MIGRATION_FLAG_KEY = "movie_recs_idb_migrated_v2";
const SYNC_CHANNEL_NAME = "movie_recs_sync_v2";

const MAX_EVENTS_RETAINED = 2500;
const EVENT_RETENTION_DAYS = 180;

const STORE_EVENTS = "interactionEvents";
const STORE_MOVIE_STATES = "movieStates";
const STORE_TASTE = "tasteProfile";
const STORE_CURSORS = "retrievalCursors";
const STORE_SESSIONS = "sessions";

let dbPromise: Promise<IDBDatabase | null> | null = null;
let eventSeq = 0;

function hasIndexedDB(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.indexedDB !== "undefined"
  );
}

export function buildCursorSignature(prefs: RecommendationPreferences): string {
  return [
    prefs.mood,
    prefs.occasion,
    prefs.discoveryMode,
    prefs.format ?? "movies",
    prefs.language || "",
    prefs.runtime,
    prefs.releasePeriod,
  ].join("|");
}

function broadcastSync(kind: string): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return;
  }
  try {
    const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    channel.postMessage({ kind, at: Date.now() });
    channel.close();
  } catch {
    // Ignore cross-tab channel failures in restricted browsers
  }
}

export function subscribeToMemorySync(onChange: () => void): () => void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return () => {};
  }
  try {
    const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    channel.onmessage = () => onChange();
    return () => channel.close();
  } catch {
    return () => {};
  }
}

async function openMemoryDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDB()) return null;
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_EVENTS)) {
          const evStore = db.createObjectStore(STORE_EVENTS, {
            keyPath: "eventId",
          });
          evStore.createIndex("by_movieId", "movieId", { unique: false });
          evStore.createIndex("by_timestamp", "timestamp", { unique: false });
          evStore.createIndex("by_type", "type", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_MOVIE_STATES)) {
          db.createObjectStore(STORE_MOVIE_STATES, { keyPath: "movieId" });
        }
        if (!db.objectStoreNames.contains(STORE_TASTE)) {
          db.createObjectStore(STORE_TASTE, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(STORE_CURSORS)) {
          db.createObjectStore(STORE_CURSORS, { keyPath: "signature" });
        }
        if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
          db.createObjectStore(STORE_SESSIONS, { keyPath: "sessionId" });
        }
      };

      req.onsuccess = () => {
        const db = req.result;
        // Prevent deadlocks if another tab upgrades the schema
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };

      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };

      req.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

function idbReqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txComplete(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("IDB transaction aborted"));
  });
}

/**
 * Idempotent one-time migration from v1 `localStorage` (`movie_recs_user_state_v1`)
 * into IndexedDB v2 `movieStates`. Keeps `localStorage` intact as a fast mirror!
 */
export async function initMemoryStore(): Promise<LocalUserState> {
  const legacy = loadUserState();
  const db = await openMemoryDb();
  if (!db) return legacy;

  try {
    const alreadyMigrated =
      typeof window !== "undefined" &&
      window.localStorage.getItem(MIGRATION_FLAG_KEY) === "1";

    if (!alreadyMigrated) {
      const tx = db.transaction([STORE_MOVIE_STATES], "readwrite");
      const store = tx.objectStore(STORE_MOVIE_STATES);
      const now = Date.now();

      const seedSummary = async (
        item: SavedMovieSummary,
        flags: Partial<MovieStateRecord>
      ) => {
        const existing = (await idbReqToPromise(
          store.get(item.id)
        )) as MovieStateRecord | undefined;
        const base: MovieStateRecord = existing ?? {
          movieId: item.id,
          title: item.title,
          releaseYear: item.releaseYear,
          posterUrl: item.posterUrl,
          genreIds: [],
          genres: item.genres,
          language: "en",
          runtime: null,
          collectionId: null,
          displayedCount: 0,
          meaningfulViewCount: 0,
          firstDisplayedAt: null,
          lastDisplayedAt: null,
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
          updatedAt: item.savedAt || now,
        };
        store.put({ ...base, ...flags, updatedAt: now });
      };

      for (const w of legacy.watched) {
        await seedSummary(w, { isWatched: true, watchedAt: w.savedAt || now });
      }
      for (const r of legacy.rejected) {
        await seedSummary(r, { isRejected: true, rejectedAt: r.savedAt || now });
      }
      for (const wl of legacy.watchlist) {
        await seedSummary(wl, {
          inWatchlist: true,
          watchlistedAt: wl.savedAt || now,
        });
      }

      await txComplete(tx);
      window.localStorage.setItem(MIGRATION_FLAG_KEY, "1");
    }

    return await readLocalUserStateFromDb(db, legacy);
  } catch {
    return legacy;
  }
}

async function readLocalUserStateFromDb(
  db: IDBDatabase,
  fallback: LocalUserState
): Promise<LocalUserState> {
  try {
    const tx = db.transaction([STORE_MOVIE_STATES], "readonly");
    const states = (await idbReqToPromise(
      tx.objectStore(STORE_MOVIE_STATES).getAll()
    )) as MovieStateRecord[];

    const toSummary = (s: MovieStateRecord, at: number | null): SavedMovieSummary => ({
      id: s.movieId,
      title: s.title,
      releaseYear: s.releaseYear,
      posterUrl: s.posterUrl,
      genres: s.genres.slice(0, 3),
      savedAt: at ?? s.updatedAt,
    });

    const watched = states
      .filter((s) => s.isWatched)
      .sort((a, b) => (b.watchedAt ?? 0) - (a.watchedAt ?? 0))
      .map((s) => toSummary(s, s.watchedAt));

    const rejected = states
      .filter((s) => s.isRejected)
      .sort((a, b) => (b.rejectedAt ?? 0) - (a.rejectedAt ?? 0))
      .map((s) => toSummary(s, s.rejectedAt));

    const watchlist = states
      .filter((s) => s.inWatchlist)
      .sort((a, b) => (b.watchlistedAt ?? 0) - (a.watchlistedAt ?? 0))
      .map((s) => toSummary(s, s.watchlistedAt));

    const next: LocalUserState = {
      ...fallback,
      watched,
      rejected,
      watchlist,
    };
    // Keep localStorage mirror fresh for instant hydration & safe rollback
    saveUserState(next);
    return next;
  } catch {
    return fallback;
  }
}

function tasteDeltaForEvent(type: InteractionEventType): number {
  switch (type) {
    case "more_like_this":
      return 1.0;
    case "watchlist_add":
      return 0.8;
    case "trailer_click":
    case "stream_provider_click":
      return 0.2;
    case "not_interested":
      return -0.35;
    case "refresh_skip":
      return -0.05;
    case "already_watched":
      // Watched in the past != loved; keep neutral by default
      return 0.0;
    default:
      return 0.0;
  }
}

/**
 * Atomically logs an append-only interaction event, updates the materialised
 * `movieStates` aggregate (preserving full multi-event lifecycle!), and updates
 * the long-term `tasteProfile` inside a single IndexedDB transaction.
 */
export async function recordInteraction(
  movie: MovieRecord,
  type: InteractionEventType,
  context: {
    sessionId: string;
    mood: MoodId;
    occasion: OccasionId;
    discoveryMode: DiscoveryMode;
    slotRole?: "anchor" | "contrast" | "discovery";
  }
): Promise<LocalUserState | null> {
  const db = await openMemoryDb();
  if (!db) return null;

  const now = Date.now();
  const event: InteractionEventRecord = {
    eventId: `${now}-${movie.id}-${++eventSeq}`,
    movieId: movie.id,
    sessionId: context.sessionId,
    type,
    timestamp: now,
    context: {
      mood: context.mood,
      occasion: context.occasion,
      discoveryMode: context.discoveryMode,
      slotRole: context.slotRole,
    },
  };

  try {
    const tx = db.transaction(
      [STORE_EVENTS, STORE_MOVIE_STATES, STORE_TASTE],
      "readwrite"
    );
    const evStore = tx.objectStore(STORE_EVENTS);
    const stateStore = tx.objectStore(STORE_MOVIE_STATES);
    const tasteStore = tx.objectStore(STORE_TASTE);

    evStore.put(event);

    const existing = (await idbReqToPromise(
      stateStore.get(movie.id)
    )) as MovieStateRecord | undefined;

    const state: MovieStateRecord = existing
      ? {
          ...existing,
          title: movie.title || existing.title,
          posterUrl: movie.posterUrl ?? existing.posterUrl,
          genreIds: movie.genreIds.length > 0 ? movie.genreIds : existing.genreIds,
          genres: movie.genres.length > 0 ? movie.genres : existing.genres,
          runtime: movie.runtime ?? existing.runtime,
          collectionId: movie.collectionId ?? existing.collectionId,
          updatedAt: now,
        }
      : {
          movieId: movie.id,
          title: movie.title,
          releaseYear: movie.releaseYear,
          posterUrl: movie.posterUrl,
          genreIds: movie.genreIds,
          genres: movie.genres,
          language: movie.language,
          runtime: movie.runtime,
          collectionId: movie.collectionId ?? null,
          displayedCount: 0,
          meaningfulViewCount: 0,
          firstDisplayedAt: null,
          lastDisplayedAt: null,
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
          updatedAt: now,
        };

    switch (type) {
      case "card_displayed":
        state.displayedCount += 1;
        state.firstDisplayedAt ??= now;
        state.lastDisplayedAt = now;
        break;
      case "card_viewed_meaningful":
        state.meaningfulViewCount += 1;
        state.lastMeaningfulViewAt = now;
        break;
      case "trailer_click":
      case "stream_provider_click":
        state.trailerClickCount += 1;
        state.lastTrailerClickAt = now;
        break;
      case "watchlist_add":
        state.inWatchlist = true;
        state.watchlistedAt = now;
        state.isRejected = false;
        break;
      case "watchlist_remove":
        state.inWatchlist = false;
        state.watchlistedAt = null;
        break;
      case "more_like_this":
        state.moreLikeThisCount += 1;
        state.lastMoreLikeThisAt = now;
        break;
      case "refresh_skip":
        state.refreshSkipCount += 1;
        state.lastRefreshSkipAt = now;
        break;
      case "not_interested":
        state.isRejected = true;
        state.rejectedAt = now;
        state.inWatchlist = false;
        break;
      case "not_interested_undo":
        state.isRejected = false;
        state.rejectedAt = null;
        break;
      case "already_watched":
        state.isWatched = true;
        state.watchedAt = now;
        state.inWatchlist = false;
        break;
      case "already_watched_undo":
        state.isWatched = false;
        state.watchedAt = null;
        break;
    }

    stateStore.put(state);

    // Update Layer 2 Long-Term Taste Profile with half-life decay on existing weights
    const delta = tasteDeltaForEvent(type);
    if (delta !== 0) {
      const featureKeys = extractMovieFeatureKeys(movie, context.mood);
      for (const key of featureKeys) {
        const prev = (await idbReqToPromise(
          tasteStore.get(key)
        )) as TasteAffinityRecord | undefined;
        const prevWeight = prev
          ? prev.rawWeight *
            halfLifeDecay(
              (now - prev.updatedAt) / 3_600_000,
              TASTE_CONFIG.halfLifeDays * 24
            )
          : 0;
        const nextRecord: TasteAffinityRecord = {
          key,
          rawWeight: Math.max(-8, Math.min(8, prevWeight + delta)),
          positiveCount: (prev?.positiveCount ?? 0) + (delta > 0 ? 1 : 0),
          negativeCount: (prev?.negativeCount ?? 0) + (delta < 0 ? 1 : 0),
          updatedAt: now,
        };
        tasteStore.put(nextRecord);
      }
    }

    await txComplete(tx);

    const isListMutation =
      type === "watchlist_add" ||
      type === "watchlist_remove" ||
      type === "not_interested" ||
      type === "not_interested_undo" ||
      type === "already_watched" ||
      type === "already_watched_undo";

    if (isListMutation) {
      broadcastSync(type);
      return await readLocalUserStateFromDb(db, loadUserState());
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Logs explicit Spot On / Off Vibe feedback + optional reason chip, updating
 * materialised movie state and applying surgical half-life decayed deltas to `tasteProfile`.
 */
export async function recordFeedbackSignal(
  movie: MovieRecord,
  params: {
    rating: "spot_on" | "missed";
    isInitialRating: boolean;
    spotOnReason?: SpotOnReason;
    missReason?: AiMissReason;
    sessionId: string;
    mood: MoodId;
    occasion: OccasionId;
    discoveryMode: DiscoveryMode;
    slotRole?: "anchor" | "contrast" | "discovery";
  }
): Promise<void> {
  const db = await openMemoryDb();
  if (!db) return;

  const now = Date.now();
  const eventType: InteractionEventType =
    params.rating === "spot_on" ? "spot_on" : "off_vibe";
  const reason = params.spotOnReason ?? params.missReason;

  const event: InteractionEventRecord = {
    eventId: `${now}-${movie.id}-${++eventSeq}`,
    movieId: movie.id,
    sessionId: params.sessionId,
    type: eventType,
    timestamp: now,
    context: {
      mood: params.mood,
      occasion: params.occasion,
      discoveryMode: params.discoveryMode,
      slotRole: params.slotRole,
      ...(reason ? { reason } : {}),
    },
  };

  try {
    const tx = db.transaction(
      [STORE_EVENTS, STORE_MOVIE_STATES, STORE_TASTE],
      "readwrite"
    );
    const evStore = tx.objectStore(STORE_EVENTS);
    const stateStore = tx.objectStore(STORE_MOVIE_STATES);
    const tasteStore = tx.objectStore(STORE_TASTE);

    evStore.put(event);

    const existing = (await idbReqToPromise(
      stateStore.get(movie.id)
    )) as MovieStateRecord | undefined;

    const state: MovieStateRecord = existing
      ? {
          ...existing,
          title: movie.title || existing.title,
          posterUrl: movie.posterUrl ?? existing.posterUrl,
          genreIds: movie.genreIds.length > 0 ? movie.genreIds : existing.genreIds,
          genres: movie.genres.length > 0 ? movie.genres : existing.genres,
          runtime: movie.runtime ?? existing.runtime,
          collectionId: movie.collectionId ?? existing.collectionId,
          updatedAt: now,
        }
      : {
          movieId: movie.id,
          title: movie.title,
          releaseYear: movie.releaseYear,
          posterUrl: movie.posterUrl,
          genreIds: movie.genreIds,
          genres: movie.genres,
          language: movie.language,
          runtime: movie.runtime,
          collectionId: movie.collectionId ?? null,
          displayedCount: 0,
          meaningfulViewCount: 0,
          firstDisplayedAt: null,
          lastDisplayedAt: null,
          lastMeaningfulViewAt: null,
          trailerClickCount: 0,
          lastTrailerClickAt: null,
          moreLikeThisCount: 0,
          lastMoreLikeThisAt: null,
          refreshSkipCount: 0,
          lastRefreshSkipAt: null,
          spotOnCount: 0,
          lastSpotOnAt: null,
          inWatchlist: false,
          watchlistedAt: null,
          isWatched: false,
          watchedAt: null,
          isRejected: false,
          rejectedAt: null,
          updatedAt: now,
        };

    if (params.rating === "spot_on" && params.isInitialRating) {
      state.spotOnCount = (state.spotOnCount ?? 0) + 1;
      state.lastSpotOnAt = now;
    } else if (
      params.rating === "missed" &&
      params.missReason !== "already_seen"
    ) {
      state.lastRefreshSkipAt = now;
    }

    stateStore.put(state);

    const deltas = computeFeedbackFeatureDeltas({
      movie,
      mood: params.mood,
      rating: params.rating,
      isInitialRating: params.isInitialRating,
      spotOnReason: params.spotOnReason,
      missReason: params.missReason,
    });

    for (const [key, delta] of deltas.entries()) {
      if (delta === 0) continue;
      const prev = (await idbReqToPromise(
        tasteStore.get(key)
      )) as TasteAffinityRecord | undefined;
      const prevWeight = prev
        ? prev.rawWeight *
          halfLifeDecay(
            (now - prev.updatedAt) / 3_600_000,
            TASTE_CONFIG.halfLifeDays * 24
          )
        : 0;
      const nextRecord: TasteAffinityRecord = {
        key,
        rawWeight: Math.max(-8, Math.min(8, prevWeight + delta)),
        positiveCount: (prev?.positiveCount ?? 0) + (delta > 0 ? 1 : 0),
        negativeCount: (prev?.negativeCount ?? 0) + (delta < 0 ? 1 : 0),
        updatedAt: now,
      };
      tasteStore.put(nextRecord);
    }

    await txComplete(tx);
  } catch {
    // Non-fatal IndexedDB persistence failure
  }
}

export async function clearMovieListInDb(
  list: "watchlist" | "watched" | "rejected"
): Promise<LocalUserState> {
  const fallback = loadUserState();
  const db = await openMemoryDb();
  if (!db) return fallback;

  try {
    const tx = db.transaction([STORE_MOVIE_STATES], "readwrite");
    const store = tx.objectStore(STORE_MOVIE_STATES);
    const all = (await idbReqToPromise(store.getAll())) as MovieStateRecord[];
    const now = Date.now();

    for (const s of all) {
      if (list === "watchlist" && s.inWatchlist) {
        store.put({ ...s, inWatchlist: false, watchlistedAt: null, updatedAt: now });
      } else if (list === "watched" && s.isWatched) {
        store.put({ ...s, isWatched: false, watchedAt: null, updatedAt: now });
      } else if (list === "rejected" && s.isRejected) {
        store.put({ ...s, isRejected: false, rejectedAt: null, updatedAt: now });
      }
    }
    await txComplete(tx);
    broadcastSync(`clear_${list}`);
    return await readLocalUserStateFromDb(db, fallback);
  } catch {
    return fallback;
  }
}

export async function removeMovieFromListInDb(
  list: "watchlist" | "watched" | "rejected",
  movieId: number
): Promise<LocalUserState> {
  const fallback = loadUserState();
  const db = await openMemoryDb();
  if (!db) return fallback;

  try {
    const tx = db.transaction([STORE_MOVIE_STATES], "readwrite");
    const store = tx.objectStore(STORE_MOVIE_STATES);
    const existing = (await idbReqToPromise(
      store.get(movieId)
    )) as MovieStateRecord | undefined;
    if (existing) {
      const now = Date.now();
      if (list === "watchlist") {
        store.put({ ...existing, inWatchlist: false, watchlistedAt: null, updatedAt: now });
      } else if (list === "watched") {
        store.put({ ...existing, isWatched: false, watchedAt: null, updatedAt: now });
      } else if (list === "rejected") {
        store.put({ ...existing, isRejected: false, rejectedAt: null, updatedAt: now });
      }
    }
    await txComplete(tx);
    broadcastSync(`remove_${list}`);
    return await readLocalUserStateFromDb(db, fallback);
  } catch {
    return fallback;
  }
}

export async function saveRetrievalCursor(
  prefs: RecommendationPreferences,
  cursor: RetrievalCursorState
): Promise<void> {
  const db = await openMemoryDb();
  if (!db) return;

  try {
    const signature = buildCursorSignature(prefs);
    const tx = db.transaction([STORE_CURSORS], "readwrite");
    const record: RetrievalCursorRecord = {
      signature,
      ...cursor,
      updatedAt: Date.now(),
    };
    tx.objectStore(STORE_CURSORS).put(record);
    await txComplete(tx);
  } catch {
    // Non-fatal
  }
}

export async function saveSessionSummary(
  summary: SessionSummaryRecord
): Promise<void> {
  const db = await openMemoryDb();
  if (!db) return;

  try {
    const tx = db.transaction([STORE_SESSIONS], "readwrite");
    const store = tx.objectStore(STORE_SESSIONS);
    store.put(summary);
    const all = (await idbReqToPromise(store.getAll())) as SessionSummaryRecord[];
    if (all.length > 50) {
      all.sort((a, b) => a.startedAt - b.startedAt);
      for (const old of all.slice(0, all.length - 50)) {
        store.delete(old.sessionId);
      }
    }
    await txComplete(tx);
  } catch {
    // Non-fatal
  }
}

export interface CompactMemoryBundle {
  hardExcludeIds: number[];
  exposurePenalties: ExposurePenaltyInput[];
  tasteVector: TasteFeatureInput[];
  noveltyBias: number;
  cursor: RetrievalCursorState | null;
  relatedSeedMovie: RelatedSeedMovie | null;
}

/**
 * Builds the compact (< 5 KB) request memory payload cleanly separating:
 * - Exposure memory (hardExcludeIds + bounded exposurePenalties)
 * - Long-term taste profile (decayed top-30 features) + noveltyBias
 * - Per-preference pagination cursor
 * - Optional saved-movie related seed matching current mood
 */
export async function buildRequestMemoryBundle(
  prefs: RecommendationPreferences,
  fallbackState: LocalUserState = EMPTY_USER_STATE
): Promise<CompactMemoryBundle> {
  const db = await openMemoryDb();
  const now = Date.now();

  if (!db) {
    return {
      hardExcludeIds: Array.from(
        new Set([
          ...fallbackState.watched.map((m) => m.id),
          ...fallbackState.rejected.map((m) => m.id),
        ])
      ),
      exposurePenalties: [],
      tasteVector: [],
      noveltyBias: 0,
      cursor: null,
      relatedSeedMovie: null,
    };
  }

  try {
    const signature = buildCursorSignature(prefs);
    const tx = db.transaction(
      [STORE_MOVIE_STATES, STORE_EVENTS, STORE_TASTE, STORE_CURSORS],
      "readonly"
    );

    const [states, events, tasteRows, cursorRow] = await Promise.all([
      idbReqToPromise(tx.objectStore(STORE_MOVIE_STATES).getAll()) as Promise<
        MovieStateRecord[]
      >,
      idbReqToPromise(tx.objectStore(STORE_EVENTS).getAll()) as Promise<
        InteractionEventRecord[]
      >,
      idbReqToPromise(tx.objectStore(STORE_TASTE).getAll()) as Promise<
        TasteAffinityRecord[]
      >,
      idbReqToPromise(tx.objectStore(STORE_CURSORS).get(signature)) as Promise<
        RetrievalCursorRecord | undefined
      >,
    ]);

    const { hardExcludeIds, exposurePenalties } = buildCompactMemoryPayload(
      states,
      events,
      now
    );

    // Extract & decay novelty preference bias separately so pref:novelty never enters tasteVector
    const noveltyRow = tasteRows.find((row) => row.key === NOVELTY_PREF_KEY);
    const decayedNovelty = noveltyRow
      ? noveltyRow.rawWeight *
        halfLifeDecay(
          (now - noveltyRow.updatedAt) / 3_600_000,
          TASTE_CONFIG.halfLifeDays * 24
        )
      : 0;
    const noveltyBias = computeNoveltyBiasFromWeight(decayedNovelty);

    // Decay long-term taste affinities on read (45-day half-life)
    const tasteVector: TasteFeatureInput[] = tasteRows
      .filter((row) => row.key !== NOVELTY_PREF_KEY)
      .map((row) => ({
        key: row.key,
        weight:
          Math.round(
            row.rawWeight *
              halfLifeDecay(
                (now - row.updatedAt) / 3_600_000,
                TASTE_CONFIG.halfLifeDays * 24
              ) *
              1000
          ) / 1000,
      }))
      .filter((x) => Math.abs(x.weight) >= 0.08)
      .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight))
      .slice(0, 30);

    // Pick at most ONE spot-on/saved/liked movie whose genres overlap the current mood as an optional related-movie seed
    const moodOpt = getMoodById(prefs.mood);
    const moodGenres = new Set([
      ...moodOpt.tmdbGenreIds,
      ...moodOpt.secondaryGenreIds,
    ]);
    const positiveSeeds = states
      .filter(
        (s) =>
          ((s.spotOnCount ?? 0) > 0 || s.inWatchlist || s.moreLikeThisCount > 0) &&
          !s.isRejected &&
          s.genreIds.some((gid) => moodGenres.has(gid))
      )
      .sort(
        (a, b) =>
          Math.max(
            b.lastSpotOnAt ?? 0,
            b.watchlistedAt ?? 0,
            b.lastMoreLikeThisAt ?? 0
          ) -
          Math.max(
            a.lastSpotOnAt ?? 0,
            a.watchlistedAt ?? 0,
            a.lastMoreLikeThisAt ?? 0
          )
      );

    const chosenSeed = positiveSeeds[0];
    const relatedSeedMovie: RelatedSeedMovie | null = chosenSeed
      ? {
          id: chosenSeed.movieId,
          title: chosenSeed.title,
          genreIds: chosenSeed.genreIds,
        }
      : null;

    // Trigger lightweight background pruning if event log exceeds cap
    if (events.length > MAX_EVENTS_RETAINED) {
      void pruneOldPassiveEvents(db, now);
    }

    return {
      hardExcludeIds,
      exposurePenalties,
      tasteVector,
      noveltyBias,
      cursor: cursorRow
        ? {
            nextPage: cursorRow.nextPage,
            strategyIndex: cursorRow.strategyIndex,
            totalPagesKnown: cursorRow.totalPagesKnown,
          }
        : null,
      relatedSeedMovie,
    };
  } catch {
    return {
      hardExcludeIds: Array.from(
        new Set([
          ...fallbackState.watched.map((m) => m.id),
          ...fallbackState.rejected.map((m) => m.id),
        ])
      ),
      exposurePenalties: [],
      tasteVector: [],
      noveltyBias: 0,
      cursor: null,
      relatedSeedMovie: null,
    };
  }
}

async function pruneOldPassiveEvents(
  db: IDBDatabase,
  now: number
): Promise<void> {
  try {
    const cutoff = now - EVENT_RETENTION_DAYS * 86_400_000;
    const tx = db.transaction([STORE_EVENTS], "readwrite");
    const store = tx.objectStore(STORE_EVENTS);
    const all = (await idbReqToPromise(store.getAll())) as InteractionEventRecord[];
    all.sort((a, b) => a.timestamp - b.timestamp);

    let remaining = all.length;
    for (const ev of all) {
      const isPassive =
        ev.type === "card_displayed" || ev.type === "card_viewed_meaningful";
      if ((isPassive && ev.timestamp < cutoff) || remaining > MAX_EVENTS_RETAINED) {
        store.delete(ev.eventId);
        remaining--;
      }
    }
    await txComplete(tx);
  } catch {
    // Non-fatal
  }
}
