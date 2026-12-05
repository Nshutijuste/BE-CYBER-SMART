import { getDictionary } from "@/i18n/server";

export default async function HowItWorks() {
  const { t } = await getDictionary();

  return (
    <section id="how" className="scroll-mt-24 relative bcs-page-bg px-6 py-28 overflow-hidden transition-colors duration-300">
      {/* Background ambient lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-[36rem] rounded-full bg-[#0066ff]/8 dark:bg-brand-blue/14 blur-3xl"
      />

      <div className="relative z-10 mx-auto max-w-6xl">
        <div className="flex flex-col gap-3">
          <span className="bcs-pill-badge w-fit">
            <span className="tabular-nums text-[#0066ff] dark:text-sky-300">02</span>
            <span>Workflow</span>
          </span>
          <h2 className="font-display text-3xl font-extrabold text-slate-950 dark:text-white sm:text-4xl lg:text-[2.75rem] tracking-tight">
            {t.how.title}
          </h2>
        </div>
        <ol className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {t.how.steps.map((step, i) => (
            <li
              key={step.title}
              className="bcs-card bcs-spotlight-card group p-6"
            >
              <span className="grid size-11 place-items-center rounded-xl bg-gradient-to-br from-[#00357a] to-[#0066ff] text-white shadow-md shadow-[#0066ff]/25 dark:from-sky-400 dark:to-[#0066ff] dark:text-[#030b1c] dark:shadow-[0_0_24px_rgba(56,189,248,0.35)] font-display text-[17px] font-black tabular-nums group-hover:scale-105 transition-transform duration-300">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="mt-5 font-display text-xl font-bold text-slate-950 dark:text-white group-hover:text-[#004181] dark:group-hover:text-sky-300 transition-colors duration-300">
                {step.title}
              </h3>
              <p className="mt-2 text-[15px] sm:text-[16px] leading-relaxed text-slate-600 dark:text-slate-300">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
