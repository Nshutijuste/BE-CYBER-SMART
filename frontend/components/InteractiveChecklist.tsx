"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

interface ChecklistSection {
  heading: string | null;
  items: { idx: number; text: string }[];
}

function parseChecklist(content: string): {
  sections: ChecklistSection[];
  total: number;
} {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const sections: ChecklistSection[] = [];
  let current: ChecklistSection = { heading: null, items: [] };
  let idx = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith("## ")) {
      if (current.heading !== null || current.items.length > 0) {
        sections.push(current);
      }
      current = { heading: line.slice(3).trim(), items: [] };
    } else if (line.startsWith("- ")) {
      const cleaned = line
        .slice(2)
        .replace(/^\[[ xX]\]\s*/, "")
        .trim();
      current.items.push({ idx: idx++, text: cleaned });
    }
  }

  if (current.heading !== null || current.items.length > 0) {
    sections.push(current);
  }

  return { sections, total: idx };
}

const EMPTY_RAW = "[]";

function subscribeChecklist(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("bcs-checklist-change", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("bcs-checklist-change", onStoreChange);
  };
}

export default function InteractiveChecklist({
  slug,
  content,
}: {
  slug: string;
  content: string;
}) {
  const { sections, total } = useMemo(() => parseChecklist(content), [content]);
  const storageKey = `bcs_checklist:${slug}`;

  const rawChecked = useSyncExternalStore(
    subscribeChecklist,
    () => {
      try {
        return window.localStorage.getItem(storageKey) ?? EMPTY_RAW;
      } catch {
        return EMPTY_RAW;
      }
    },
    () => EMPTY_RAW,
  );

  const checked = useMemo<number[]>(() => {
    try {
      const parsed = JSON.parse(rawChecked);
      return Array.isArray(parsed)
        ? parsed.filter((n): n is number => typeof n === "number")
        : [];
    } catch {
      return [];
    }
  }, [rawChecked]);

  const writeChecked = useCallback(
    (next: number[]) => {
      try {
        if (next.length === 0) {
          window.localStorage.removeItem(storageKey);
        } else {
          window.localStorage.setItem(storageKey, JSON.stringify(next));
        }
        window.dispatchEvent(new Event("bcs-checklist-change"));
      } catch {
        // ignore storage errors
      }
    },
    [storageKey],
  );

  const toggle = (idx: number) => {
    const next = checked.includes(idx)
      ? checked.filter((item) => item !== idx)
      : [...checked, idx];
    writeChecked(next);
  };

  const reset = () => writeChecked([]);

  const doneCount = checked.length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  return (
    <div className="space-y-8">
      {/* Live completion meter */}
      <div className="rounded-[3px] border border-slate-200 bg-slate-50/90 p-4 dark:border-white/10 dark:bg-white/5 space-y-2.5">
        <div className="flex items-center justify-between text-[13px] font-bold">
          <span className="text-slate-700 dark:text-slate-200 tabular-nums">
            {doneCount} / {total} ({pct}%)
          </span>
          {doneCount > 0 && (
            <button
              type="button"
              onClick={reset}
              className="text-[12px] font-semibold text-[#004181] hover:underline dark:text-[#b2cde3]"
            >
              Reset
            </button>
          )}
        </div>
        <div className="h-2 w-full overflow-hidden rounded-[3px] bg-slate-200 dark:bg-white/10">
          <div
            className="h-full bg-[#004181] dark:bg-brand-lime transition-all duration-300 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Checklist sections */}
      {sections.map((section, secIdx) => (
        <section key={secIdx} className="space-y-3">
          {section.heading && (
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {section.heading}
            </h2>
          )}
          <div className="space-y-2.5">
            {section.items.map((item) => {
              const isDone = checked.includes(item.idx);
              return (
                <button
                  key={item.idx}
                  type="button"
                  role="checkbox"
                  aria-checked={isDone}
                  onClick={() => toggle(item.idx)}
                  className={`group flex w-full items-start gap-3.5 rounded-[3px] border p-3.5 text-left transition-all duration-200 ${
                    isDone
                      ? "border-[#004181]/30 bg-[#004181]/5 dark:border-brand-lime/35 dark:bg-brand-lime/10"
                      : "border-slate-200/90 bg-white/80 hover:border-[#004181]/40 hover:bg-white dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-[#b2cde3]/35 dark:hover:bg-white/[0.06]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] border transition-colors ${
                      isDone
                        ? "border-[#004181] bg-[#004181] text-white dark:border-brand-lime dark:bg-brand-lime dark:text-[#001433]"
                        : "border-slate-400 bg-white group-hover:border-[#004181] dark:border-slate-500 dark:bg-transparent dark:group-hover:border-[#b2cde3]"
                    }`}
                  >
                    {isDone && (
                      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-current">
                        <path d="M6.5 11.2 3.3 8l1.1-1.1 2.1 2.1 5.1-5.1L12.7 5z" />
                      </svg>
                    )}
                  </span>
                  <span
                    className={`text-[15px] sm:text-[16px] leading-relaxed transition-colors ${
                      isDone
                        ? "text-slate-500 line-through dark:text-slate-400"
                        : "text-slate-800 dark:text-slate-100"
                    }`}
                  >
                    {item.text}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
