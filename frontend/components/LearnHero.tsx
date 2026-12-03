import type { ReactNode } from "react";

const TICKS = Array.from({ length: 72 }, (_, i) => i * 5);
const DOTS = Array.from({ length: 36 }, (_, i) => i * 10);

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
    <header className="relative overflow-hidden py-10 sm:py-16 lg:py-20 text-center">
      {/* Centered monumental radial-tick dial inspired by Abron Studio */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[420px] w-[420px] sm:h-[560px] sm:w-[560px] opacity-80 dark:opacity-75"
      >
        <svg viewBox="0 0 240 240" className="h-full w-full animate-dial-spin">
          <circle
            cx="120"
            cy="120"
            r="108"
            fill="none"
            stroke="currentColor"
            strokeWidth="0.7"
            className="text-[#004181]/35 dark:text-[#b2cde3]/35"
          />
          <g stroke="currentColor" className="text-[#004181]/60 dark:text-[#b2cde3]/65">
            {TICKS.map((deg) => (
              <line
                key={deg}
                x1="120"
                y1="12"
                x2="120"
                y2={deg % 30 === 0 ? "26" : deg % 15 === 0 ? "21" : "17"}
                strokeWidth={deg % 30 === 0 ? "1.3" : "0.8"}
                transform={`rotate(${deg} 120 120)`}
              />
            ))}
          </g>
          <g fill="currentColor" className="text-[#004181]/75 dark:text-[#b2cde3]/80">
            {DOTS.map((deg) => (
              <circle
                key={deg}
                cx="120"
                cy="36"
                r="1.15"
                transform={`rotate(${deg} 120 120)`}
              />
            ))}
          </g>
        </svg>
        <div className="absolute inset-24 rounded-full bg-gradient-to-b from-white/50 via-white/25 to-transparent blur-2xl dark:from-[#002966]/35 dark:via-[#001433]/15 dark:to-transparent" />
      </div>

      <div className="relative z-10 mx-auto max-w-3xl space-y-6">
        {eyebrow && (
          <span className="inline-flex items-center gap-2 rounded-[3px] border border-[#004181]/20 bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#004181] backdrop-blur-sm dark:border-[#b2cde3]/25 dark:bg-white/5 dark:text-[#b2cde3]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0066ff] dark:bg-brand-lime" />
            {eyebrow}
          </span>
        )}

        <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.08]">
          {words.map((word, idx) => (
            <span
              key={`${word}-${idx}`}
              style={{ animationDelay: `${idx * 70}ms` }}
              className="animate-word-reveal inline-block mr-[0.26em] last:mr-0"
            >
              {word}
            </span>
          ))}
        </h1>

        <p className="animate-blur-sweep mx-auto max-w-2xl text-[17px] sm:text-[19px] leading-relaxed text-slate-700 dark:text-slate-200/90">
          {subtitle}
        </p>

        {children && <div className="pt-3 flex justify-center">{children}</div>}
      </div>
    </header>
  );
}
