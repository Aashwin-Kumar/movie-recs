import { Loader2 } from "lucide-react";

export default function CountryCinemaLoading() {
  return (
    <div role="status" aria-live="polite" className="flex min-h-dvh flex-col">
      {/* Immersive dark hero placeholder */}
      <div className="flex min-h-[430px] w-full flex-col justify-end border-b-[3px] border-[#111111] bg-[#0B0C10] sm:min-h-[500px]">
        <div className="mx-auto w-full max-w-5xl px-4 pb-10 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#111111] bg-[#D0FF00] px-4 py-1.5 text-xs font-extrabold text-[#111111]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            <span>Fetching country cinema...</span>
          </div>
          <div className="mt-4 h-11 w-64 animate-pulse rounded-xl bg-white/15 sm:w-96" />
          <div className="mt-3 h-4 w-80 max-w-full animate-pulse rounded bg-white/10" />
        </div>
      </div>

      {/* 3-card skeleton grid */}
      <div className="mx-auto w-full max-w-5xl px-4 pt-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="nb-card flex gap-3.5 rounded-2xl p-4 opacity-70 sm:p-5"
            >
              <div className="aspect-[2/3] w-[86px] shrink-0 animate-pulse rounded-xl bg-[#111111]/12" />
              <div className="flex-1 space-y-2.5 pt-1">
                <div className="h-4 w-3/4 animate-pulse rounded bg-[#111111]/12" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-[#111111]/12" />
                <div className="h-3 w-full animate-pulse rounded bg-[#111111]/12" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
