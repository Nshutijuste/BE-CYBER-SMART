import KineticCard from "@/components/KineticCard";
import Reveal from "@/components/Reveal";
import { getDictionary } from "@/i18n/server";

export default async function HowItWorks() {
  const { t } = await getDictionary();

  return (
    <section
      id="how"
      className="scroll-mt-24 relative bcs-page-bg px-6 py-28 overflow-hidden transition-colors duration-300"
    >
      {/* Background ambient lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-[36rem] rounded-full bg-[#0066ff]/8 dark:bg-brand-blue/14 blur-3xl"
      />

      <div className="relative z-10 mx-auto max-w-[88rem] px-0 sm:px-2 lg:px-6">
        <Reveal>
          <div className="flex flex-col gap-3">
            <span className="bcs-pill-badge w-fit">
              <span className="tabular-nums text-[#0066ff] dark:text-sky-300">02</span>
              <span>Live Protection Flow</span>
            </span>
            <h2 className="font-display text-3xl font-extrabold text-slate-950 dark:text-white sm:text-4xl lg:text-[2.75rem] tracking-tight">
              {t.how.title}
            </h2>
          </div>
        </Reveal>

        <div className="relative mt-14">
          {/* Animated SVG flowing energy beam connecting all 4 steps on desktop */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1200 40"
            preserveAspectRatio="none"
            className="pointer-events-none absolute left-12 right-12 top-11 hidden h-8 w-[calc(100%-6rem)] lg:block"
          >
            <line
              x1="0"
              y1="20"
              x2="1200"
              y2="20"
              stroke="currentColor"
              strokeWidth="2"
              className="text-[#0066ff]/18 dark:text-sky-400/20"
            />
            <line
              x1="0"
              y1="20"
              x2="1200"
              y2="20"
              stroke="url(#bcsFlowGrad)"
              strokeWidth="3.5"
              strokeLinecap="round"
              className="bcs-flow-beam"
            />
            <defs>
              <linearGradient id="bcsFlowGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#0066ff" stopOpacity="0" />
                <stop offset="50%" stopColor="#38bdf8" stopOpacity="1" />
                <stop offset="100%" stopColor="#0066ff" stopOpacity="0" />
              </linearGradient>
            </defs>
          </svg>

          <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {t.how.steps.map((step, i) => (
              <li key={step.title} className="h-full">
                <Reveal delayMs={i * 110} className="h-full">
                  <KineticCard className="group h-full p-6">
                    <div className="relative z-10 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <span className="grid size-12 place-items-center rounded-[2px] bg-gradient-to-br from-[#00357a] to-[#0066ff] text-white shadow-md shadow-[#0066ff]/30 dark:from-sky-400 dark:to-[#0066ff] dark:text-[#030b1c] dark:shadow-[0_0_24px_rgba(56,189,248,0.4)] font-display text-[17px] font-black tabular-nums group-hover:scale-110 transition-transform duration-300">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="bcs-pulse-dot size-2 rounded-full bg-[#0066ff]/60 text-[#0066ff] dark:bg-sky-300/80 dark:text-sky-300" />
                      </div>
                      <h3 className="mt-6 font-display text-xl font-bold text-slate-950 dark:text-white group-hover:text-[#004181] dark:group-hover:text-sky-300 transition-colors duration-300">
                        {step.title}
                      </h3>
                      <p className="mt-2.5 text-[15px] sm:text-[16px] leading-relaxed text-slate-600 dark:text-slate-300">
                        {step.body}
                      </p>
                    </div>
                  </KineticCard>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
