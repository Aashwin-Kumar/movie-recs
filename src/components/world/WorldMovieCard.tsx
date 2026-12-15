import { ExternalLink, Star } from "lucide-react";
import { MoviePoster } from "@/components/MoviePoster";
import { WatchlistButton } from "@/components/WatchlistButton";
import { LANGUAGE_LABEL_MAP } from "@/lib/taxonomy";
import { getCountryByCode } from "@/lib/world/countries";
import type { MovieRecord } from "@/types/movie";

interface WorldMovieCardProps {
  movie: MovieRecord & {
    releaseDate?: string;
    originCountries?: string[];
    bayesianRating?: number;
  };
  /** Index to alternate folder tab accents consistent with LandingPageShell */
  index?: number;
  /** When true, displays Month + Year from `releaseDate` (used in Just Released) */
  showMonthYear?: boolean;
  showCountryBadge?: boolean;
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function formatReleaseBadge(releaseDate: string | undefined, releaseYear: number, showMonthYear: boolean): string {
  if (showMonthYear && releaseDate && /^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) {
    const monthIndex = Number(releaseDate.slice(5, 7)) - 1;
    const month = MONTH_NAMES[monthIndex];
    if (month) return `${month} ${releaseDate.slice(0, 4)}`;
  }
  return String(releaseYear);
}

export function WorldMovieCard({
  movie,
  index = 0,
  showMonthYear = false,
  showCountryBadge = false,
}: WorldMovieCardProps) {
  const displayRating = movie.rating;
  const langLabel =
    LANGUAGE_LABEL_MAP[movie.language] ?? movie.language.toUpperCase();
  const originProfile =
    showCountryBadge && movie.originCountries?.[0]
      ? getCountryByCode(movie.originCountries[0])
      : null;
  const tabBg = index % 2 === 0 ? "#D0FF00" : "#00BCC8";
  const releaseLabel = formatReleaseBadge(
    movie.releaseDate,
    movie.releaseYear,
    showMonthYear
  );

  return (
    <div className="relative flex h-full flex-col pt-3">
      {/* Regular FilmRecommender folder tab */}
      <div
        aria-hidden="true"
        className="absolute left-4 top-0 h-4 w-20 rounded-t-lg border-[2.5px] border-b-0 border-[#111111]"
        style={{ backgroundColor: tabBg }}
      />
      <article className="nb-card flex flex-1 flex-col justify-between overflow-hidden rounded-2xl p-4 sm:p-5">
        <div className="min-w-0">
          <div className="flex items-start gap-3.5">
            {/* Decorative, non-clickable poster consistent with LandingPageShell */}
            <div className="shrink-0" style={{ width: "86px" }}>
              <MoviePoster
                title={movie.title}
                releaseYear={movie.releaseYear}
                genres={movie.genres}
                posterUrl={movie.posterUrl}
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5 text-xs font-bold text-[#4B4F58]">
                <span className="shrink-0 rounded-md border border-[#111111] bg-[#FAFBF7] px-2 py-0.5 text-[#111111]">
                  {releaseLabel}
                </span>
                {displayRating !== null && (
                  <span
                    title={
                      typeof movie.bayesianRating === "number"
                        ? `TMDB ${displayRating.toFixed(1)} (Confidence-adjusted ${movie.bayesianRating.toFixed(1)})`
                        : `TMDB ${displayRating.toFixed(1)}`
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-[#111111] bg-[#D0FF00] px-2 py-0.5 text-[11px] font-extrabold text-[#111111]"
                  >
                    <Star
                      className="h-3 w-3 fill-[#111111]"
                      aria-hidden="true"
                    />
                    {displayRating.toFixed(1)}
                  </span>
                )}
              </div>

              <h3 className="mt-2 line-clamp-2 break-words font-display text-base uppercase leading-snug text-[#111111] sm:text-[17px]">
                {movie.title}
              </h3>

              <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px] font-bold text-[#4B4F58]">
                <span className="truncate">{langLabel}</span>
                {originProfile && (
                  <span className="truncate text-[#111111]">
                    · {originProfile.flag} {originProfile.name}
                  </span>
                )}
              </div>

              <div className="mt-2 flex flex-wrap gap-1">
                {movie.genres.slice(0, 2).map((genre) => (
                  <span
                    key={genre}
                    className="max-w-[115px] truncate rounded-md border border-[#111111] bg-[#FAFBF7] px-2 py-0.5 text-[10px] font-bold text-[#111111]"
                  >
                    {genre}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <p className="mt-3 line-clamp-3 min-h-[3.6rem] text-xs leading-relaxed text-[#33363F] sm:text-sm">
            {movie.overview || "Explore this verified selection from world cinema."}
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t-2 border-dashed border-[#111111]/15 pt-3.5">
          {movie.trailerUrl && (
            <a
              href={movie.trailerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#D0FF00] px-3 py-1.5 text-xs font-extrabold text-[#111111] transition hover:bg-[#c2ef00]"
            >
              Watch Trailer
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
          <WatchlistButton movie={movie} />
        </div>
      </article>
    </div>
  );
}
