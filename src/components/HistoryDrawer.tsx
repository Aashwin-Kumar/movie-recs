"use client";

import { useState } from "react";
import { Bookmark, Check, Trash2, ThumbsDown, X } from "lucide-react";
import type { LocalUserState, SavedMovieSummary } from "@/types/movie";

interface HistoryDrawerProps {
  open: boolean;
  userState: LocalUserState;
  onClose: () => void;
  onRemoveItem: (list: "watchlist" | "watched" | "rejected", id: number) => void;
  onClearList: (list: "watchlist" | "watched" | "rejected") => void;
}

type TabKey = "watchlist" | "watched" | "rejected";

export function HistoryDrawer({
  open,
  userState,
  onClose,
  onRemoveItem,
  onClearList,
}: HistoryDrawerProps) {
  const [activeTab, setActiveTab] = useState<TabKey>("watchlist");

  if (!open) return null;

  const tabs: Array<{
    key: TabKey;
    label: string;
    count: number;
    icon: typeof Bookmark;
  }> = [
    {
      key: "watchlist",
      label: "Watchlist",
      count: userState.watchlist.length,
      icon: Bookmark,
    },
    {
      key: "watched",
      label: "Watched",
      count: userState.watched.length,
      icon: Check,
    },
    {
      key: "rejected",
      label: "Hidden",
      count: userState.rejected.length,
      icon: ThumbsDown,
    },
  ];

  const items: SavedMovieSummary[] = userState[activeTab];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#111111]/55"
      role="dialog"
      aria-modal="true"
      aria-label="Your movie lists"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l-[3px] border-[#111111] bg-[#FAFBF7] p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b-2 border-[#111111] pb-4">
          <div>
            <h2 className="font-display text-xl uppercase text-[#111111]">
              Your Lists
            </h2>
            <p className="text-xs font-medium text-[#4B4F58]">
              Stored locally in your browser. No account needed.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close your lists"
            className="nb-btn rounded-xl bg-white p-2 text-[#111111]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-1.5 sm:gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center justify-center gap-1 rounded-xl border-2 border-[#111111] px-1.5 py-2 text-[11px] font-extrabold transition sm:px-2.5 sm:text-xs ${
                  active
                    ? "bg-[#D0FF00] text-[#111111] shadow-[2px_2px_0px_#111111]"
                    : "bg-white text-[#111111] hover:bg-[#00BCC8]/15"
                }`}
              >
                <Icon className="hidden h-3.5 w-3.5 shrink-0 sm:inline" aria-hidden="true" />
                <span className="truncate">{tab.label}</span>
                <span className="shrink-0 rounded-full bg-[#111111] px-1.5 py-0.5 text-[10px] text-white">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex-1 overflow-y-auto pr-1">
          {items.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#111111]/30 bg-white px-6 text-center">
              <p className="font-display text-base uppercase text-[#111111]">
                Nothing here yet
              </p>
              <p className="mt-1 text-xs font-medium text-[#4B4F58]">
                {activeTab === "watchlist"
                  ? "Your rainy-day stash is empty. Tap Save for Later on anything you want to keep — zero signup, stored privately on this device."
                  : activeTab === "watched"
                  ? "Movies you mark Seen It won't be suggested again."
                  : "Movies you skip stay out of your future picks."}
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#111111] bg-white px-3.5 py-3 shadow-[3px_3px_0px_#111111]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-[#111111]">
                      {item.title}
                    </p>
                    <p className="text-xs font-medium text-[#4B4F58]">
                      {item.releaseYear}
                      {item.genres.length > 0
                        ? ` · ${item.genres.slice(0, 2).join(", ")}`
                        : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(activeTab, item.id)}
                    aria-label={`Remove ${item.title}`}
                    className="shrink-0 rounded-lg border-2 border-[#111111] bg-[#FAFBF7] p-1.5 text-[#111111] transition hover:bg-[#FF5C8D] hover:text-white"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="mt-4 border-t-2 border-[#111111] pt-3">
            <button
              type="button"
              onClick={() => onClearList(activeTab)}
              className="nb-btn w-full rounded-xl bg-[#FF5C8D] py-2.5 text-xs font-extrabold uppercase tracking-wide text-white"
            >
              Clear {activeTab} list
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
