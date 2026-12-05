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
    `inline-flex items-center rounded-[8px] px-4 py-2 text-[14px] font-bold transition-all duration-200 ${
      active
        ? "bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-sm shadow-[#0066ff]/30 dark:from-[#0052cc] dark:to-[#0066ff] dark:text-white dark:ring-1 dark:ring-sky-300/40"
        : "text-slate-600 hover:bg-[#0066ff]/8 hover:text-[#004181] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
    }`;

  const pillClass = (active: boolean) =>
    `inline-flex items-center rounded-[8px] px-3.5 py-1.5 text-[12px] font-semibold transition-all duration-200 ${
      active
        ? "border border-[#0066ff]/30 bg-[#0066ff]/10 text-[#004181] shadow-2xs dark:border-sky-400/40 dark:bg-sky-400/15 dark:text-sky-200"
        : "border border-transparent text-slate-600 hover:border-slate-200 hover:bg-white/80 hover:text-slate-900 dark:text-slate-400 dark:hover:border-white/10 dark:hover:bg-white/5 dark:hover:text-slate-200"
    }`;

  return (
    <div className="flex flex-col items-center gap-4">
      <nav
        aria-label="Learn categories"
        className="inline-flex flex-wrap justify-center gap-1 rounded-[8px] border border-slate-200/90 bg-white/85 p-1.5 shadow-sm backdrop-blur-xl dark:border-sky-400/20 dark:bg-[#081736]/85"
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
