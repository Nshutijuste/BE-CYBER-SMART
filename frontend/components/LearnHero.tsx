import type { ReactNode } from "react";

const TICKS = Array.from({ length: 60 }, (_, i) => i * 6);
const DOTS = Array.from({ length: 24 }, (_, i) => i * 15);

export default function LearnHero({
  title,
  subtitle,
  eyebrow,
  children,
}: {
  title: string;
  subtitle: string;
  eyebrow?: string;
  children?: ReactNode;
}) {
  const words = title.trim().split(/\s+/);

  return (
    <header className="relative overflow-hidden rounded-[3px] border border-slate-300/80 bg-white/85 px-6 py-10 sm:px-10 sm:py-12 shadow-sm dark:border-white/10 dark:bg-[#001d47]/80">
      {/* Radial-tick security dial motif inspired by Abron Studio */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 sm:right-6 sm:-top-16 h-[340px] w-[340px] sm:h-[420px] sm:w-[420px] opacity-35 dark:opacity-25"
      >
        <svg viewBox="0 0 200 200" className="h-full w-full animate-dial-spin">
          <g stroke="currentColor" className="text-[#004181]/40 dark:text-[#b2cde3]/40">
            {TICKS.map((deg) => (
              <line
                key={deg}
                x1="100"
                y1="10"
                x2="100"
                y2={deg % 30 === 0 ? "22" : "16"}
                strokeWidth={deg % 30 === 0 ? "1.1" : "0.6"}
                transform={`rotate(${deg} 100 100)`}
              />
            ))}
          </g>
          <g fill="currentColor" className="text-[#004181]/55 dark:text-[#b2cde3]/55">
            {DOTS.map((deg) => (
              <circle
                key={deg}
                cx="100"
                cy="32"
                r="1"
                transform={`rotate(${deg} 100 100)`}
              />
            ))}
          </g>
        </svg>
      </div>

      <div className="relative z-10 space-y-5">
        {eyebrow && (
          <span className="inline-block rounded-[3px] bg-[#1e344f]/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#1e344f] dark:bg-[#b2cde3]/15 dark:text-[#b2cde3]">
            {eyebrow}
          </span>
        )}

        <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.12]">
          {words.map((word, idx) => (
            <span
              key={`${word}-${idx}`}
              style={{ animationDelay: `${idx * 65}ms` }}
              className="animate-word-reveal inline-block mr-[0.26em] last:mr-0"
            >
              {word}
            </span>
          ))}
        </h1>

        <p className="animate-blur-sweep max-w-2xl text-[17px] sm:text-[18px] leading-relaxed text-slate-600 dark:text-slate-300">
          {subtitle}
        </p>

        {children && <div className="pt-1">{children}</div>}
      </div>
    </header>
  );
}
