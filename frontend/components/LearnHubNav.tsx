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
    `inline-flex items-center rounded-[3px] px-4 py-2 text-[14px] font-bold transition-all duration-200 ${
      active
        ? "bg-[#1e344f] text-white shadow-sm dark:bg-[#b2cde3] dark:text-[#001433]"
        : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
    }`;

  const pillClass = (active: boolean) =>
    `inline-flex items-center rounded-[3px] px-3 py-1 text-[12px] font-semibold transition-all duration-200 ${
      active
        ? "bg-[#004181]/12 text-[#004181] ring-1 ring-[#004181]/30 dark:bg-brand-lime/15 dark:text-brand-lime dark:ring-brand-lime/35"
        : "text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-200"
    }`;

  return (
    <div className="flex flex-col items-center gap-3.5">
      <nav
        aria-label="Learn categories"
        className="inline-flex flex-wrap justify-center gap-1 rounded-[3px] border border-slate-300/80 bg-white/80 p-1 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-[#001d47]/80"
      >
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

      <div className="flex flex-wrap justify-center items-center gap-1.5">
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
