"use client";

import { useEffect, useState } from "react";
import { Bookmark } from "lucide-react";
import { HistoryDrawer } from "@/components/HistoryDrawer";
import { WATCHLIST_SYNC_EVENT } from "@/components/WatchlistButton";
import { ENGINE_FEATURE_FLAGS } from "@/lib/engineConfig";
import {
  clearMovieListInDb,
  initMemoryStore,
  removeMovieFromListInDb,
  subscribeToMemorySync,
} from "@/lib/memoryDb";
import {
  EMPTY_USER_STATE,
  clearList,
  loadUserState,
  removeFromList,
} from "@/lib/storage";
import type { LocalUserState } from "@/types/movie";

export function HeaderListsButton() {
  const [userState, setUserState] = useState<LocalUserState>(EMPTY_USER_STATE);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const sync = () => {
      setUserState(loadUserState());
    };
    sync();

    if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
      void initMemoryStore().then((synced) => setUserState(synced));
    }

    window.addEventListener(WATCHLIST_SYNC_EVENT, sync);
    window.addEventListener("storage", sync);
    const unsub = ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2
      ? subscribeToMemorySync(() => {
          void initMemoryStore().then((synced) => setUserState(synced));
        })
      : () => {};

    return () => {
      window.removeEventListener(WATCHLIST_SYNC_EVENT, sync);
      window.removeEventListener("storage", sync);
      unsub();
    };
  }, []);

  const totalSaved =
    userState.watchlist.length +
    userState.watched.length +
    userState.rejected.length;

  const handleRemove = (
    list: "watchlist" | "watched" | "rejected",
    id: number
  ) => {
    const next = removeFromList(userState, list, id);
    setUserState(next);
    if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
      void removeMovieFromListInDb(list, id);
    }
    window.dispatchEvent(new CustomEvent(WATCHLIST_SYNC_EVENT));
  };

  const handleClear = (list: "watchlist" | "watched" | "rejected") => {
    const next = clearList(userState, list);
    setUserState(next);
    if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
      void clearMovieListInDb(list);
    }
    window.dispatchEvent(new CustomEvent(WATCHLIST_SYNC_EVENT));
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="nb-btn inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-white px-2.5 text-xs font-extrabold text-[#111111] sm:h-auto sm:px-3.5 sm:py-2 sm:text-sm"
      >
        <Bookmark className="h-4 w-4 shrink-0 stroke-[2.5]" aria-hidden="true" />
        <span>Lists</span>
        {totalSaved > 0 && (
          <span className="rounded-md bg-[#111111] px-1.5 py-0.5 text-[10px] font-extrabold text-[#D0FF00]">
            {totalSaved}
          </span>
        )}
      </button>

      <HistoryDrawer
        open={open}
        userState={userState}
        onClose={() => setOpen(false)}
        onRemoveItem={handleRemove}
        onClearList={handleClear}
      />
    </>
  );
}
