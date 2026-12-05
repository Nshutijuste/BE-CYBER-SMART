import Link from "next/link";
import OpenChatButton from "@/components/OpenChatButton";
import Orb from "@/components/Orb";
import { getDictionary } from "@/i18n/server";

const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-lime";
const rise = "motion-safe:animate-rise";

export default async function Hero() {
  const { t } = await getDictionary();

  return (
    <section
      id="start"
      className="relative z-10 mx-auto grid w-full max-w-7xl flex-1 items-center gap-10 px-4 pb-20 pt-28 sm:px-8 md:grid-cols-[1.25fr_0.75fr] lg:grid-cols-2 md:gap-10 lg:gap-20 xl:gap-28 md:pb-36 md:pt-36"
    >
      <div className="max-w-xl lg:max-w-2xl text-center md:text-left mx-auto md:mx-0">
        <div className={`${rise} mb-5 flex justify-center md:justify-start`}>
          <span className="bcs-pill-badge">
            <span className="bcs-pulse-dot size-2 rounded-full bg-[#0066ff] text-[#0066ff] dark:bg-brand-lime dark:text-brand-lime" />
            <span>{t.hero.chipSafe}</span>
          </span>
        </div>
        <h1
          className={`${rise} font-display text-3xl font-extrabold leading-[1.12] tracking-tight sm:text-5xl lg:text-[3.25rem] text-slate-950 dark:text-white [animation-delay:80ms]`}
        >
          {t.hero.title}
        </h1>
        <p
          className={`${rise} mt-5 max-w-lg text-[17px] sm:text-[19px] leading-relaxed text-slate-600 dark:text-slate-300 [animation-delay:200ms]`}
        >
          {t.hero.body}
        </p>
        <div className={`${rise} mt-8 sm:mt-10 flex flex-col sm:inline-flex sm:flex-row sm:flex-nowrap items-stretch sm:items-center justify-center md:justify-start gap-3 sm:gap-4 [animation-delay:320ms]`}>
          <Link
            href="/triage"
            className={`bcs-btn-primary bcs-sheen inline-flex min-h-12 w-full sm:w-auto shrink-0 whitespace-nowrap items-center justify-center gap-2 px-7 py-3.5 text-[15px] sm:text-[17px] ${focus}`}
          >
            <span>{t.hero.check}</span>
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="size-4"
              aria-hidden="true"
            >
              <path d="M4 10h12m-5-5 5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
          <OpenChatButton
            className={`bcs-btn-secondary inline-flex min-h-12 w-full sm:w-auto shrink-0 whitespace-nowrap items-center justify-center px-7 py-3.5 text-[15px] sm:text-[17px] ${focus}`}
          >
            {t.hero.scammed}
          </OpenChatButton>
        </div>
      </div>

      <div className={`${rise} relative hidden md:flex justify-center md:justify-end [animation-delay:450ms]`}>
        <div
          aria-hidden="true"
          className="bcs-aura-breathe pointer-events-none absolute -inset-8 rounded-full bg-[radial-gradient(circle,rgba(0,102,255,0.16),transparent_68%)] dark:bg-[radial-gradient(circle,rgba(56,189,248,0.22),transparent_68%)] blur-2xl"
        />
        <Orb safe={t.hero.chipSafe} risky={t.hero.chipRisk} />
      </div>
    </section>
  );
}
