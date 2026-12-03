import Link from "next/link";

import { AUDIENCES, LEARN_KINDS, type LearnKind } from "@/lib/learn";

type Labels = {
  allKinds: string;
  allAudiences: string;
  kinds: Record<LearnKind, string>;
  audiences: Record<(typeof AUDIENCES)[number], string>;
};

export default function LearnHubNav({
  activeKind,
  activeAudience,
  labels,
}: {
  activeKind: LearnKind | "all";
  activeAudience: string | null;
  labels: Labels;
}) {
  const audienceQuery = activeAudience ? `?audience=${encodeURIComponent(activeAudience)}` : "";
  const basePath = activeKind === "all" ? "/learn" : `/learn/${activeKind}`;

  const tabClass = (active: boolean) =>
    `inline-flex items-center rounded-[3px] px-4 py-2 text-[14px] sm:text-[15px] font-bold transition-colors ${
      active
        ? "bg-[#1e344f] text-white shadow-sm dark:bg-[#b2cde3] dark:text-[#001433]"
        : "border border-slate-300 bg-white/90 text-slate-700 hover:border-[#1e344f]/40 hover:text-slate-900 dark:border-white/15 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
    }`;

  const pillClass = (active: boolean) =>
    `inline-flex items-center rounded-[3px] px-3 py-1.5 text-[13px] font-semibold transition-colors ${
      active
        ? "bg-[#004181] text-white dark:bg-brand-lime dark:text-[#001433]"
        : "border border-slate-300/80 bg-white/70 text-slate-600 hover:bg-white dark:border-white/15 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
    }`;

  return (
    <div className="space-y-4">
      <nav aria-label="Learn categories" className="flex flex-wrap gap-2">
        <Link href={`/learn${audienceQuery}`} className={tabClass(activeKind === "all")}>
          {labels.allKinds}
        </Link>
        {LEARN_KINDS.map((kind) => (
          <Link
            key={kind}
            href={`/learn/${kind}${audienceQuery}`}
            className={tabClass(activeKind === kind)}
          >
            {labels.kinds[kind]}
          </Link>
        ))}
      </nav>

      <div className="flex flex-wrap items-center gap-2">
        <Link href={basePath} className={pillClass(!activeAudience)}>
          {labels.allAudiences}
        </Link>
        {AUDIENCES.map((aud) => (
          <Link
            key={aud}
            href={`${basePath}?audience=${aud}`}
            className={pillClass(activeAudience === aud)}
          >
            {labels.audiences[aud]}
          </Link>
        ))}
      </div>
    </div>
  );
}
