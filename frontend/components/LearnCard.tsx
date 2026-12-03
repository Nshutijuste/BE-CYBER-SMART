import Link from "next/link";

import type { Audience, ContentSummary, LearnKind } from "@/lib/learn";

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
  return (
    <Link
      href={`/learn/${kind}/${item.slug}`}
      className="group relative flex h-full flex-col justify-between overflow-hidden rounded-[3px] border border-slate-300/80 bg-white/90 p-6 shadow-sm backdrop-blur-sm transition-all duration-300 ease-out hover:-translate-y-1.5 hover:border-[#004181]/60 hover:bg-white hover:shadow-xl dark:border-white/10 dark:bg-[#001d47]/85 dark:hover:border-[#b2cde3]/45 dark:hover:bg-[#002357] dark:hover:shadow-[0_18px_36px_-12px_rgba(0,102,255,0.32)]"
    >
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[2px] origin-left scale-x-0 bg-[#004181] transition-transform duration-300 ease-out group-hover:scale-x-100 dark:bg-brand-lime"
      />
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-[3px] bg-[#1e344f]/10 px-2.5 py-0.5 text-[12px] font-bold uppercase tracking-wider text-[#1e344f] dark:bg-[#b2cde3]/15 dark:text-[#b2cde3]">
            {item.topic}
          </span>
          {item.fallback && (
            <span className="rounded-[3px] border border-amber-400/50 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-300">
              {fallbackBadge}
            </span>
          )}
        </div>

        <h3 className="mt-4 font-display text-lg sm:text-xl font-bold leading-snug text-slate-900 group-hover:text-[#004181] dark:text-white dark:group-hover:text-[#b2cde3] transition-colors">
          {item.title}
        </h3>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">
          {item.summary}
        </p>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3.5 dark:border-white/10">
        <div className="flex flex-wrap gap-1.5">
          {item.audiences.map((aud) => (
            <span
              key={aud}
              className="rounded-[3px] bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-white/5 dark:text-slate-300"
            >
              {audienceLabels[aud as Audience] ?? aud}
            </span>
          ))}
        </div>
        <span className="inline-flex items-center gap-1 text-[13px] font-bold text-[#004181] dark:text-[#b2cde3]">
          <span className="group-hover:underline">{readMoreLabel}</span>
          <span className="inline-block transition-transform duration-200 group-hover:translate-x-1">
            →
          </span>
        </span>
      </div>
    </Link>
  );
}
