import KineticCard from "@/components/KineticCard";
import { getDictionary } from "@/i18n/server";

export default async function GoldenRule() {
  const { t } = await getDictionary();

  return (
    <section
      id="rule"
      className="scroll-mt-24 relative bg-white dark:bg-[#030b1c] px-6 py-24 overflow-hidden transition-colors duration-300"
    >
      <div className="relative z-10 mx-auto max-w-6xl">
        <KineticCard className="p-8 sm:p-12 md:p-14">
          {/* Signature luminous curved bottom-edge DarkBlue spotlight arch */}
          <div
            aria-hidden="true"
            className="bcs-aurora-arch pointer-events-none absolute -bottom-24 left-1/2 h-44 w-[85%] rounded-full bg-gradient-to-r from-[#004181]/25 via-[#0066ff]/35 to-sky-400/25 dark:from-[#0066ff]/30 dark:via-sky-400/40 dark:to-[#0052cc]/30 blur-3xl"
          />

          <div className="relative z-10">
            <div className="flex items-center justify-between gap-4 mb-6">
              <div className="inline-flex size-12 items-center justify-center rounded-[8px] border border-[#0066ff]/25 bg-[#0066ff]/10 text-[#004181] dark:border-sky-400/30 dark:bg-sky-400/12 dark:text-sky-300 shadow-sm dark:shadow-[0_0_24px_rgba(56,189,248,0.28)]">
                <svg
                  viewBox="0 0 24 24"
                  className="size-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </div>
              <span className="bcs-pill-badge">
                <span className="tabular-nums text-[#0066ff] dark:text-sky-300">03</span>
                <span>Golden Principle</span>
              </span>
            </div>

            <h2 className="font-display text-3xl font-extrabold leading-tight text-slate-950 dark:text-white sm:text-4xl">
              {t.rule.title}
            </h2>
            <p className="mt-4 text-[17px] sm:text-[19px] leading-relaxed text-slate-600 dark:text-slate-300">
              {t.rule.body}
            </p>
          </div>
        </KineticCard>
      </div>
    </section>
  );
}
