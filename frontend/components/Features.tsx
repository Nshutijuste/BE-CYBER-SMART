import Link from "next/link";
import OpenChatButton from "@/components/OpenChatButton";
import { getDictionary } from "@/i18n/server";

const ORDER = ["learn", "help", "check", "report"] as const;

type FeatureKey = (typeof ORDER)[number];

const BANNERS: Record<
  FeatureKey,
  {
    tag: string;
    gradient: string;
    icon: React.ReactNode;
  }
> = {
  learn: {
    tag: "Security Education",
    gradient: "from-[#002966] via-[#004181] to-[#005bb5]",
    icon: (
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
        <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z" />
        <path d="M6 6h10" />
        <path d="M6 10h10" />
      </svg>
    ),
  },
  help: {
    tag: "Incident Recovery",
    gradient: "from-[#003366] via-[#004d99] to-[#0066cc]",
    icon: (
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
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="M12 8v4" />
        <path d="M12 16h.01" />
      </svg>
    ),
  },
  check: {
    tag: "Threat Scanner",
    gradient: "from-[#002966] via-[#004181] to-[#005bb5]",
    icon: (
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
        <circle cx="11" cy="11" r="7" />
        <path d="m21 21-4.35-4.35" />
        <path d="m8 11 2 2 4-4" />
      </svg>
    ),
  },
  report: {
    tag: "Evidence & Directives",
    gradient: "from-[#003366] via-[#004d99] to-[#0066cc]",
    icon: (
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
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <path d="m9 15 2 2 4-4" />
      </svg>
    ),
  },
};

export default async function Features() {
  const { t } = await getDictionary();

  return (
    <section
      id="what"
      className="scroll-mt-24 relative bg-white dark:bg-[#030b1c] px-6 py-28 overflow-hidden transition-colors duration-300"
    >
      {/* Background ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 top-1/4 size-[26rem] rounded-full bg-[#0066ff]/8 dark:bg-brand-blue/18 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 bottom-10 size-80 rounded-full bg-sky-400/10 dark:bg-sky-400/12 blur-3xl"
      />

      <div className="relative z-10 mx-auto max-w-6xl">
        <div className="flex flex-col gap-3">
          <span className="bcs-pill-badge w-fit">
            <span className="tabular-nums text-[#0066ff] dark:text-sky-300">01</span>
            <span>Core Capabilities</span>
          </span>
          <h2 className="font-display text-3xl font-extrabold text-slate-950 dark:text-white sm:text-4xl lg:text-[2.75rem] tracking-tight">
            {t.what.title}
          </h2>
        </div>

        <ul className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {ORDER.map((key, idx) => {
            const banner = BANNERS[key];
            const stepNum = String(idx + 1).padStart(2, "0");
            const inner = (
              <div>
                {/* Top Graphic Banner */}
                <div
                  className={`relative flex h-36 w-full items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br ${banner.gradient} text-white shadow-inner`}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[radial-gradient(#ffffff1c_1px,transparent_1px)] [background-size:12px_12px] opacity-75"
                  />
                  <span className="absolute left-3 top-3 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-bold tracking-wider tabular-nums text-sky-100 backdrop-blur-sm">
                    {stepNum}
                  </span>
                  <div className="relative z-10 flex flex-col items-center gap-2 text-center px-3">
                    <div className="grid size-11 place-items-center rounded-xl border border-white/25 bg-white/12 text-white shadow-sm backdrop-blur-sm transition-transform duration-300 group-hover:scale-110">
                      {banner.icon}
                    </div>
                    <span className="text-[11px] font-bold tracking-widest uppercase text-blue-100">
                      {banner.tag}
                    </span>
                  </div>
                </div>

                <h3 className="mt-5 font-display text-lg font-bold text-slate-950 dark:text-white group-hover:text-[#004181] dark:group-hover:text-sky-300 transition-colors">
                  {t.what.cards[key].title}
                </h3>
                <p className="mt-2 text-[15px] sm:text-[16px] leading-relaxed text-slate-600 dark:text-slate-300">
                  {t.what.cards[key].body}
                </p>
              </div>
            );

            return (
              <li
                key={key}
                className="bcs-card bcs-spotlight-card group flex flex-col justify-between p-5"
              >
                {key === "help" ? (
                  <OpenChatButton className="block w-full text-left rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-lime">
                    {inner}
                  </OpenChatButton>
                ) : (
                  <Link
                    href={
                      key === "learn"
                        ? "/learn"
                        : key === "report"
                          ? "/report"
                          : key === "check"
                            ? "/detect"
                            : "/triage"
                    }
                    className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-lime"
                  >
                    {inner}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
