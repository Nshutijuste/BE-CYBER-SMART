"use client";

import { useEffect, useState } from "react";

export interface JourneySection {
  id: string;
  label: string;
  count: number;
}

export default function LearnJourneyRail({
  sections,
}: {
  sections: JourneySection[];
}) {
  const [activeId, setActiveId] = useState(sections[0]?.id ?? "");

  useEffect(() => {
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
          }
        }
      },
      { rootMargin: "-25% 0px -55% 0px", threshold: 0.01 },
    );

    for (const sec of sections) {
      const el = document.getElementById(sec.id);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [sections]);

  if (sections.length <= 1) return null;

  return (
    <aside className="hidden lg:block lg:w-56 shrink-0">
      <nav
        aria-label="Learn Hub sections"
        className="sticky top-28 rounded-[3px] border border-slate-300/80 bg-white/85 p-4 shadow-sm dark:border-white/10 dark:bg-[#001d47]/80 space-y-1.5"
      >
        {sections.map((sec, idx) => {
          const isActive = activeId === sec.id;
          const indexLabel = String(idx + 1).padStart(2, "0");

          return (
            <a
              key={sec.id}
              href={`#${sec.id}`}
              className={`group flex items-center justify-between rounded-[3px] px-3 py-2 text-[13px] font-semibold transition-all duration-200 ${
                isActive
                  ? "bg-[#004181] text-white shadow-sm dark:bg-[#b2cde3] dark:text-[#001433]"
                  : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <span
                  className={`font-mono text-[11px] ${
                    isActive
                      ? "text-white/80 dark:text-[#001433]/75"
                      : "text-slate-400 dark:text-slate-500"
                  }`}
                >
                  {indexLabel}
                </span>
                <span>{sec.label}</span>
              </span>
              <span
                className={`rounded-[3px] px-1.5 py-0.5 text-[11px] font-bold ${
                  isActive
                    ? "bg-white/20 text-white dark:bg-[#001433]/15 dark:text-[#001433]"
                    : "bg-slate-200/70 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                }`}
              >
                {sec.count}
              </span>
            </a>
          );
        })}
      </nav>
    </aside>
  );
}
