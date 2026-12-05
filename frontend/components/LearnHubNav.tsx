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
    `inline-flex shrink-0 whitespace-nowrap items-center rounded-[8px] px-2.5 py-1.5 text-[12px] sm:px-4 sm:py-2 sm:text-[14px] font-bold tracking-tight transition-all duration-200 ${
      active
        ? "bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-sm shadow-[#0066ff]/30 dark:from-[#0052cc] dark:to-[#0066ff] dark:text-white dark:ring-1 dark:ring-sky-300/40"
        : "text-slate-700 hover:bg-[#0066ff]/10 hover:text-[#004181] dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white"
    }`;

  const pillClass = (active: boolean) =>
    `inline-flex items-center rounded-[8px] border px-2.5 py-1 text-[11.5px] sm:px-3.5 sm:py-1.5 sm:text-[13px] font-semibold backdrop-blur-md transition-all duration-200 ${
      active
        ? "border-[#0066ff]/50 bg-[#0066ff]/12 text-[#00357a] shadow-2xs shadow-[#0066ff]/15 dark:border-sky-400/50 dark:bg-sky-400/18 dark:text-sky-100"
        : "border-slate-300/85 bg-white/92 text-slate-700 shadow-2xs hover:border-[#0066ff]/40 hover:bg-white hover:text-[#004181] dark:border-sky-400/20 dark:bg-[#081736]/85 dark:text-slate-200 dark:hover:border-sky-400/40 dark:hover:bg-[#0e2654] dark:hover:text-white"
    }`;

  return (
    <div className="flex w-full max-w-full flex-col items-center gap-2.5 sm:gap-3.5">
      <nav
        aria-label="Learn categories"
        className="inline-flex max-w-full flex-nowrap items-center gap-0.5 sm:gap-1.5 overflow-x-auto rounded-[8px] border border-slate-300/90 bg-white/95 p-1 sm:p-1.5 shadow-[0_12px_30px_-10px_rgba(0,41,102,0.16)] backdrop-blur-xl dark:border-sky-400/25 dark:bg-[#081736]/92 dark:shadow-[0_12px_30px_-10px_rgba(0,0,0,0.6)]"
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

      <div className="flex flex-wrap justify-center items-center gap-1.5 sm:gap-2">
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
