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

  const activeIdx = Math.max(
    0,
    sections.findIndex((s) => s.id === activeId),
  );
  const activeSection = sections[activeIdx] ?? sections[0];
  const progressPct = ((activeIdx + 1) / sections.length) * 100;

  return (
    <aside className="hidden lg:block lg:w-72 xl:w-80 shrink-0">
      <div className="sticky top-28 space-y-6 rounded-[2px] border border-slate-300/70 bg-white/75 p-6 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-[#001d47]/70">
        {/* Giant editorial index + active track readout */}
        <div className="space-y-2">
          <div className="flex items-baseline justify-between">
            <span className="font-display text-5xl font-extrabold tracking-tight text-[#004181] dark:text-[#b2cde3] tabular-nums transition-all duration-300">
              {String(activeIdx + 1).padStart(2, "0")}
            </span>
            <span className="font-mono text-[12px] font-semibold text-slate-500 dark:text-slate-400">
              / {String(sections.length).padStart(2, "0")}
            </span>
          </div>
          <p className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {activeSection?.label}
          </p>
          <div className="h-[2px] w-full overflow-hidden rounded-[2px] bg-slate-200 dark:bg-white/10">
            <div
              className="h-full bg-[#004181] dark:bg-brand-lime transition-all duration-500 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Track selector */}
        <nav aria-label="Learn Hub sections" className="space-y-1.5">
          {sections.map((sec, idx) => {
            const isActive = activeId === sec.id;
            const indexLabel = String(idx + 1).padStart(2, "0");

            return (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className={`group flex items-center justify-between rounded-[2px] px-3 py-2.5 text-[14px] font-semibold transition-all duration-200 ${
                  isActive
                    ? "bg-[#004181] text-white shadow-sm translate-x-1 dark:bg-[#b2cde3] dark:text-[#001433]"
                    : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 hover:translate-x-0.5 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                }`}
              >
                <span className="flex items-center gap-3">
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
                  className={`rounded-[2px] px-2 py-0.5 text-[11px] font-bold tabular-nums ${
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
      </div>
    </aside>
  );
}
