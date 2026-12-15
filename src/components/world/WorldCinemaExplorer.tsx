"use client";

import { useState } from "react";
import { ArrowRight, Globe2, Loader2, RefreshCw } from "lucide-react";
import type {
  RankedWorldMovie,
  WorldCategoryId,
  WorldCountryCode,
  WorldDiscoveryResult,
} from "@/lib/world/types";
import { WorldMovieCard } from "./WorldMovieCard";

interface WorldCinemaExplorerProps {
  id: string;
  heading: string;
  description: string;
  countryCode: WorldCountryCode;
  category: Extract<WorldCategoryId, "just-released" | "popular">;
  initialResult: WorldDiscoveryResult;
  /** Additional movie IDs to exclude when paginating (e.g. movies already shown in Just Released) */
  baseExcludeIds?: number[];
}

const MAX_RETRIES = 2;

export function WorldCinemaExplorer({
  id,
  heading,
  description,
  countryCode,
  category,
  initialResult,
  baseExcludeIds = [],
}: WorldCinemaExplorerProps) {
  const [movies, setMovies] = useState<RankedWorldMovie[]>(initialResult.movies);
  const [showAll, setShowAll] = useState<boolean>(false);
  const [page, setPage] = useState<number>(initialResult.page);
  const [hasMore, setHasMore] = useState<boolean>(initialResult.hasMore);
  const [notice, setNotice] = useState<string | null>(initialResult.notice);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState<number>(0);

  const fetchNextPage = async (targetPage: number) => {
    if (loadingMore) return;
    setLoadingMore(true);
    setError(null);

    try {
      const allExcluded = Array.from(
        new Set([...baseExcludeIds, ...movies.map((m) => m.id)])
      );
      const params = new URLSearchParams({
        country: countryCode,
        category,
        decade: "any",
        page: String(targetPage),
        limit: "9",
      });
      if (allExcluded.length > 0) {
        params.set("excludeIds", allExcluded.join(","));
      }

      const res = await fetch(`/api/world-cinema?${params.toString()}`);
      if (!res.ok) throw new Error(`HTTP_${res.status}`);

      const data = (await res.json()) as WorldDiscoveryResult;
      const existingIds = new Set(movies.map((m) => m.id));
      const uniqueNew = data.movies.filter((m) => !existingIds.has(m.id));

      setMovies((prev) => [...prev, ...uniqueNew]);
      setPage(data.page);
      setHasMore(data.hasMore && uniqueNew.length > 0);
      if (data.notice && movies.length === 0) {
        setNotice(data.notice);
      }
      setRetryCount(0);
    } catch {
      setError("Could not load additional films right now. Please try again.");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleLoadMore = () => {
    if (!hasMore || loadingMore) return;
    void fetchNextPage(page + 1);
  };

  const handleRetry = () => {
    if (retryCount >= MAX_RETRIES) return;
    setRetryCount((c) => c + 1);
    void fetchNextPage(page + 1);
  };

  const visibleMovies = showAll ? movies : movies.slice(0, 3);
  const showMonthYear = category === "just-released";

  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="space-y-5">
      <div className="max-w-2xl">
        <h2
          id={`${id}-heading`}
          className="font-display text-2xl uppercase leading-tight text-[#111111] sm:text-3xl"
        >
          {heading}
        </h2>
        <p className="mt-1.5 text-sm font-medium leading-relaxed text-[#4B4F58]">
          {description}
        </p>
      </div>

      {notice && movies.length > 0 && (
        <p className="text-xs font-medium text-[#4B4F58]">{notice}</p>
      )}

      {/* Empty State */}
      {movies.length === 0 && (
        <div className="nb-card rounded-2xl p-8 text-center">
          <Globe2
            className="mx-auto h-6 w-6 text-[#008C96]"
            aria-hidden="true"
          />
          <p className="mt-3 font-display text-lg uppercase text-[#111111]">
            {notice ?? "No verified films available in this collection right now"}
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-xs font-medium text-[#4B4F58]">
            We only display verified titles originating from this country and
            never fill missing slots with unrelated films.
          </p>
        </div>
      )}

      {/* Regular FilmRecommender 3-Column Card Grid */}
      {movies.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {visibleMovies.map((movie, idx) => (
              <WorldMovieCard
                key={movie.id}
                index={idx}
                movie={movie}
                showMonthYear={showMonthYear}
              />
            ))}
          </div>

          {error && (
            <div className="pt-2 text-center">
              <p className="text-xs font-bold text-[#111111]">{error}</p>
              {retryCount < MAX_RETRIES && (
                <button
                  type="button"
                  onClick={handleRetry}
                  className="nb-btn mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-[#D0FF00] px-4 py-2 text-xs font-extrabold text-[#111111]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Try Again
                </button>
              )}
            </div>
          )}

          <div className="flex justify-center pt-3">
            {!showAll && movies.length > 3 ? (
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="nb-btn inline-flex items-center gap-2 rounded-xl bg-[#D0FF00] px-5 py-2.5 text-xs font-extrabold text-[#111111] sm:text-sm"
              >
                View All ({movies.length} Films)
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : hasMore ? (
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="nb-btn inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-extrabold text-[#111111] disabled:cursor-wait disabled:opacity-60 sm:text-sm"
              >
                {loadingMore && (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                )}
                {loadingMore ? "Fetching Movies..." : "Load More Films"}
              </button>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
