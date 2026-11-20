import Link from "next/link";
import { Clapperboard, ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center justify-center px-4 text-center">
      <div className="nb-card-lg rounded-3xl p-8">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border-2 border-[#111111] bg-[#D0FF00] text-[#111111] shadow-[3px_3px_0px_#111111]">
          <Clapperboard className="h-6 w-6 stroke-[2.5]" aria-hidden="true" />
        </span>
        <p className="mt-5 inline-block rounded-full border-2 border-[#111111] bg-[#00BCC8] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[#111111]">
          404 — Page Not Found
        </p>
        <h1 className="mt-3 font-display text-3xl uppercase leading-tight text-[#111111]">
          We couldn&apos;t find that page
        </h1>
        <p className="mt-3 text-sm font-medium text-[#4B4F58]">
          Head back to Movie Recs to get three personalised movie suggestions in
          seconds.
        </p>
        <Link
          href="/"
          className="nb-btn mt-7 inline-flex items-center gap-2 rounded-2xl bg-[#D0FF00] px-6 py-3 font-display text-sm uppercase text-[#111111]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Movie Recs
        </Link>
      </div>
    </main>
  );
}
