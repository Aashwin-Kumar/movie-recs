import type {
  LocalUserState,
  MoodId,
  MovieRecord,
  RecommendationPreferences,
  SavedMovieSummary,
} from "../types/movie.ts";

const STORAGE_KEY = "movie_recs_user_state_v1";

export const EMPTY_USER_STATE: LocalUserState = {
  watched: [],
  rejected: [],
  watchlist: [],
  likedGenreIds: [],
  likedMoods: [],
};

function isBrowser(): boolean {
  try {
    return (
      typeof window !== "undefined" && typeof window.localStorage !== "undefined"
    );
  } catch {
    return false;
  }
}

export function loadUserState(): LocalUserState {
  if (!isBrowser()) return EMPTY_USER_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_USER_STATE;
    const parsed = JSON.parse(raw) as Partial<LocalUserState>;
    return {
      watched: Array.isArray(parsed.watched) ? parsed.watched : [],
      rejected: Array.isArray(parsed.rejected) ? parsed.rejected : [],
      watchlist: Array.isArray(parsed.watchlist) ? parsed.watchlist : [],
      likedGenreIds: Array.isArray(parsed.likedGenreIds) ? parsed.likedGenreIds : [],
      likedMoods: Array.isArray(parsed.likedMoods) ? parsed.likedMoods : [],
      lastPreferences: parsed.lastPreferences,
    };
  } catch {
    return EMPTY_USER_STATE;
  }
}

export function saveUserState(state: LocalUserState): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / private browsing errors gracefully
  }
}

export function toMovieSummary(movie: MovieRecord): SavedMovieSummary {
  return {
    id: movie.id,
    title: movie.title,
    releaseYear: movie.releaseYear,
    posterUrl: movie.posterUrl,
    genres: movie.genres.slice(0, 3),
    savedAt: Date.now(),
  };
}

export function addWatchedMovie(
  state: LocalUserState,
  movie: MovieRecord
): LocalUserState {
  const summary = toMovieSummary(movie);
  const next: LocalUserState = {
    ...state,
    watched: [summary, ...state.watched.filter((m) => m.id !== movie.id)].slice(0, 150),
    watchlist: state.watchlist.filter((m) => m.id !== movie.id),
  };
  saveUserState(next);
  return next;
}

export function addRejectedMovie(
  state: LocalUserState,
  movie: MovieRecord
): LocalUserState {
  const summary = toMovieSummary(movie);
  const next: LocalUserState = {
    ...state,
    rejected: [summary, ...state.rejected.filter((m) => m.id !== movie.id)].slice(
      0,
      150
    ),
    watchlist: state.watchlist.filter((m) => m.id !== movie.id),
  };
  saveUserState(next);
  return next;
}

export function toggleWatchlistMovie(
  state: LocalUserState,
  movie: MovieRecord,
  activeMood?: MoodId
): LocalUserState {
  const exists = state.watchlist.some((m) => m.id === movie.id);
  const watchlist = exists
    ? state.watchlist.filter((m) => m.id !== movie.id)
    : [toMovieSummary(movie), ...state.watchlist].slice(0, 100);

  const likedGenreIds = exists
    ? state.likedGenreIds
    : Array.from(new Set([...movie.genreIds, ...state.likedGenreIds])).slice(0, 10);

  const likedMoods =
    exists || !activeMood
      ? state.likedMoods
      : Array.from(new Set([activeMood, ...state.likedMoods])).slice(0, 5);

  const next: LocalUserState = {
    ...state,
    watchlist,
    likedGenreIds,
    likedMoods,
  };
  saveUserState(next);
  return next;
}

export function recordPositiveInterest(
  state: LocalUserState,
  movie: MovieRecord,
  activeMood: MoodId
): LocalUserState {
  const likedGenreIds = Array.from(
    new Set([...movie.genreIds, ...state.likedGenreIds])
  ).slice(0, 10);
  const likedMoods = Array.from(
    new Set([activeMood, ...(movie.moods ?? []), ...state.likedMoods])
  ).slice(0, 5);

  const next: LocalUserState = {
    ...state,
    likedGenreIds,
    likedMoods,
  };
  saveUserState(next);
  return next;
}

export function removeFromList(
  state: LocalUserState,
  list: "watched" | "rejected" | "watchlist",
  movieId: number
): LocalUserState {
  const next: LocalUserState = {
    ...state,
    [list]: state[list].filter((m) => m.id !== movieId),
  };
  saveUserState(next);
  return next;
}

export function clearList(
  state: LocalUserState,
  list: "watched" | "rejected" | "watchlist"
): LocalUserState {
  const next: LocalUserState = {
    ...state,
    [list]: [],
  };
  saveUserState(next);
  return next;
}

export function saveLastPreferences(
  state: LocalUserState,
  prefs: RecommendationPreferences
): LocalUserState {
  const next: LocalUserState = {
    ...state,
    lastPreferences: prefs,
  };
  saveUserState(next);
  return next;
}
