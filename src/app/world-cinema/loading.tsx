import { Loader2 } from "lucide-react";

export default function WorldCinemaLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 pb-16 pt-10 sm:px-6 lg:px-8"
    >
      <div className="inline-flex w-fit items-center gap-2 rounded-full border-2 border-[#111111] bg-[#D0FF00] px-4 py-1.5 text-xs font-extrabold text-[#111111] shadow-[2px_2px_0px_#111111]">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        <span>Loading Cinema Around the World...</span>
      </div>

      <div className="mt-5 h-10 w-72 animate-pulse rounded-xl bg-[#111111]/10" />
      <div className="mt-3 h-4 w-96 max-w-full animate-pulse rounded bg-[#111111]/10" />

      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="nb-card rounded-2xl p-4 opacity-70">
            <div className="aspect-[16/9] w-full animate-pulse rounded-xl bg-[#111111]/12" />
            <div className="mt-4 h-5 w-1/2 animate-pulse rounded bg-[#111111]/12" />
            <div className="mt-2 h-3.5 w-5/6 animate-pulse rounded bg-[#111111]/10" />
          </div>
        ))}
      </div>
    </div>
  );
}
