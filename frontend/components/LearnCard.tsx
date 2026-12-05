import Link from "next/link";

import KineticCard from "@/components/KineticCard";
import type { Audience, ContentSummary, LearnKind } from "@/lib/learn";

const KIND_ACCENT: Record<LearnKind, { dot: string; badge: string }> = {
  lessons: {
    dot: "bg-[#0066ff] dark:bg-sky-400",
    badge:
      "border-[#0066ff]/20 bg-[#0066ff]/8 text-[#004181] dark:border-sky-400/25 dark:bg-sky-400/12 dark:text-sky-200",
  },
  scams: {
    dot: "bg-rose-500 dark:bg-rose-400",
    badge:
      "border-rose-500/20 bg-rose-500/8 text-rose-700 dark:border-rose-400/25 dark:bg-rose-400/12 dark:text-rose-200",
  },
  guides: {
    dot: "bg-amber-500 dark:bg-amber-400",
    badge:
      "border-amber-500/25 bg-amber-500/10 text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/12 dark:text-amber-200",
  },
  checklists: {
    dot: "bg-emerald-500 dark:bg-emerald-400",
    badge:
      "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/25 dark:bg-emerald-400/12 dark:text-emerald-200",
  },
};

export default function LearnCard({
  kind,
  item,
  audienceLabels,
  fallbackBadge,
  readMoreLabel,
}: {
  kind: LearnKind;
  item: ContentSummary;
  audienceLabels: Record<Audience, string>;
  fallbackBadge: string;
  readMoreLabel: string;
}) {
  const accent = KIND_ACCENT[kind];

  return (
    <KineticCard className="group h-full overflow-hidden">
      <Link
        href={`/learn/${kind}/${item.slug}`}
        className="relative z-10 flex h-full flex-col justify-between p-6 sm:p-7 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-lime"
      >
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r from-[#00357a] via-[#0066ff] to-sky-400 transition-transform duration-300 ease-out group-hover:scale-x-100"
        />

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-[8px] border px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${accent.badge}`}
            >
              <span className={`size-1.5 rounded-full ${accent.dot}`} />
              {item.topic}
            </span>
            {item.fallback && (
              <span className="rounded-[8px] border border-amber-400/50 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-300">
                {fallbackBadge}
              </span>
            )}
          </div>

          <h3 className="mt-5 font-display text-xl font-bold leading-snug text-slate-950 group-hover:text-[#004181] dark:text-white dark:group-hover:text-sky-300 transition-colors">
            {item.title}
          </h3>
          <p className="mt-2.5 text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">
            {item.summary}
          </p>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-4 dark:border-sky-400/15">
          <div className="flex flex-wrap gap-1.5">
            {item.audiences.map((aud) => (
              <span
                key={aud}
                className="rounded-[8px] border border-slate-200/90 bg-slate-50/90 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
              >
                {audienceLabels[aud as Audience] ?? aud}
              </span>
            ))}
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#0066ff]/8 px-3 py-1 text-[12px] font-bold text-[#004181] transition-all duration-200 group-hover:bg-[#0066ff] group-hover:text-white dark:bg-sky-400/12 dark:text-sky-200 dark:group-hover:bg-sky-400 dark:group-hover:text-[#030b1c]">
            <span>{readMoreLabel}</span>
            <span className="inline-block transition-transform duration-200 group-hover:translate-x-0.5">
              →
            </span>
          </span>
        </div>
      </Link>
    </KineticCard>
  );
}
