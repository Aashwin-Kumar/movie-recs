"use client";

import { useEffect, useState } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { ENGINE_FEATURE_FLAGS } from "@/lib/engineConfig";
import { recordInteraction } from "@/lib/memoryDb";
import { loadUserState, toggleWatchlistMovie } from "@/lib/storage";
import type { MovieRecord } from "@/types/movie";

export const WATCHLIST_SYNC_EVENT = "filmrecommender-watchlist-sync";

interface WatchlistButtonProps {
  movie: MovieRecord;
}

export function WatchlistButton({ movie }: WatchlistButtonProps) {
  const [isSaved, setIsSaved] = useState(false);

  useEffect(() => {
    const sync = () => {
      const state = loadUserState();
      setIsSaved(state.watchlist.some((m) => m.id === movie.id));
    };
    sync();

    window.addEventListener(WATCHLIST_SYNC_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(WATCHLIST_SYNC_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [movie.id]);

  const handleToggle = () => {
    const current = loadUserState();
    const wasSaved = current.watchlist.some((m) => m.id === movie.id);
    const updated = toggleWatchlistMovie(current, movie);
    setIsSaved(updated.watchlist.some((m) => m.id === movie.id));

    if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
      void recordInteraction(
        movie,
        wasSaved ? "watchlist_remove" : "watchlist_add",
        {
          sessionId: "world-cinema",
          mood: "feel-good",
          occasion: "alone",
          discoveryMode: "balanced",
        }
      );
    }

    window.dispatchEvent(new CustomEvent(WATCHLIST_SYNC_EVENT));
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-pressed={isSaved}
      className={`inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] px-3 py-1.5 text-xs font-extrabold text-[#111111] transition ${
        isSaved ? "bg-[#00BCC8]" : "bg-white hover:bg-[#FAFBF7]"
      }`}
    >
      {isSaved ? (
        <>
          <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Saved
        </>
      ) : (
        <>
          <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
          Watchlist
        </>
      )}
    </button>
  );
}
