import Link from "next/link";
import KineticCard from "@/components/KineticCard";
import OpenChatButton from "@/components/OpenChatButton";
import Reveal from "@/components/Reveal";
import { getDictionary } from "@/i18n/server";

const ORDER = ["learn", "check", "help", "report"] as const;

type FeatureKey = (typeof ORDER)[number];

const META: Record<
  FeatureKey,
  {
    tag: string;
    span: string;
    href?: string;
  }
> = {
  learn: {
    tag: "Security Education",
    span: "lg:col-span-7",
    href: "/learn",
  },
  check: {
    tag: "Threat Scanner",
    span: "lg:col-span-5",
    href: "/detect",
  },
  help: {
    tag: "Incident Recovery",
    span: "lg:col-span-5",
  },
  report: {
    tag: "Evidence & Directives",
    span: "lg:col-span-7",
    href: "/report",
  },
};

function FeatureVisual({ feature }: { feature: FeatureKey }) {
  if (feature === "learn") {
    return (
      <div className="relative flex h-44 w-full flex-col justify-between overflow-hidden rounded-[8px] border border-slate-200/80 bg-gradient-to-br from-[#f2f7ff] via-white to-[#e8f1ff] p-4 dark:border-sky-400/20 dark:from-[#07193a] dark:via-[#0a214a] dark:to-[#041029]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full bg-[#0066ff]/12 dark:bg-sky-400/18 blur-2xl"
        />
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="bcs-float-slow inline-flex items-center gap-2 rounded-[8px] border border-[#0066ff]/20 bg-white/95 px-3 py-1 text-[11px] font-bold text-[#00357a] shadow-xs dark:border-sky-400/30 dark:bg-[#0d2859]/90 dark:text-sky-200">
            <span className="bcs-pulse-dot size-2 rounded-full bg-[#0066ff] text-[#0066ff] dark:bg-sky-300 dark:text-sky-300" />
            Interactive Modules
          </div>
          <span className="rounded-[8px] bg-[#0066ff]/10 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#004181] dark:bg-sky-400/15 dark:text-sky-300">
            88% Mastery
          </span>
        </div>

        <div className="relative z-10 space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="h-7 flex-1 rounded-[8px] border border-slate-200/90 bg-white/90 px-3 flex items-center justify-between text-[11px] font-semibold text-slate-700 shadow-xs dark:border-white/10 dark:bg-[#0c234d]/80 dark:text-slate-200">
              <span>Phishing &amp; MoMo Scams</span>
              <span className="text-[#0066ff] dark:text-sky-300">✓</span>
            </div>
            <div className="bcs-float-delayed hidden sm:flex h-7 items-center rounded-[8px] border border-[#0066ff]/25 bg-[#0066ff]/10 px-2.5 text-[11px] font-bold text-[#004181] dark:border-sky-400/30 dark:bg-sky-400/15 dark:text-sky-200">
              +120 XP
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <span>Defense Readiness</span>
              <span className="tabular-nums text-[#004181] dark:text-sky-300">Live</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
              <div className="bcs-progress-bar h-full rounded-full bg-gradient-to-r from-[#00357a] via-[#0066ff] to-sky-400" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (feature === "check") {
    return (
      <div className="relative flex h-44 w-full flex-col justify-between overflow-hidden rounded-[8px] border border-slate-200/80 bg-gradient-to-br from-[#001d4a] via-[#002f73] to-[#0047a8] p-4 text-white shadow-inner dark:border-sky-400/25">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(#ffffff1f_1px,transparent_1px)] [background-size:14px_14px] opacity-60"
        />
        {/* Sweeping laser scanline */}
        <div
          aria-hidden="true"
          className="bcs-scanline pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-transparent via-sky-300/35 to-transparent"
        />

        <div className="relative z-10 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-100 backdrop-blur-sm">
            <span className="bcs-pulse-dot size-1.5 rounded-full bg-sky-300 text-sky-300" />
            AI URL &amp; SMS Radar
          </span>
          <span className="font-mono text-[11px] font-bold tabular-nums text-sky-200">
            0.14s
          </span>
        </div>

        <div className="relative z-10 space-y-2">
          <div className="rounded-[8px] border border-white/15 bg-black/25 px-3 py-2 font-mono text-[11px] text-sky-100 backdrop-blur-md truncate">
            https://verify-momo-rw[.]secure-login.co
          </div>
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="rounded-[8px] bg-rose-500/25 border border-rose-300/40 px-2.5 py-0.5 text-rose-100">
              High Risk · 94%
            </span>
            <span className="text-sky-200/90">Typosquatting</span>
          </div>
        </div>
      </div>
    );
  }

  if (feature === "help") {
    return (
      <div className="relative flex h-44 w-full flex-col justify-between overflow-hidden rounded-[8px] border border-slate-200/80 bg-gradient-to-br from-[#f4f8ff] via-white to-[#eaf2ff] p-4 dark:border-sky-400/20 dark:from-[#061838] dark:via-[#091f47] dark:to-[#041028]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#004181] dark:text-sky-300">
            Live Triage Assistant
          </span>
          <span className="inline-flex items-center gap-1 rounded-[8px] bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            24/7 Ready
          </span>
        </div>

        <div className="space-y-2">
          <div className="bcs-float-slow ml-auto max-w-[82%] rounded-[8px] rounded-[8px] bg-[#004181] px-3 py-1.5 text-[11px] font-medium text-white shadow-sm dark:bg-[#0066ff]">
            I clicked a fake bank link &amp; entered my PIN…
          </div>
          <div className="bcs-float-delayed mr-auto flex max-w-[86%] items-center gap-2 rounded-[8px] rounded-[8px] border border-slate-200/90 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 shadow-xs dark:border-sky-400/20 dark:bg-[#0e2a5c] dark:text-slate-100">
            <span>Step 1: Freeze MoMo/card now</span>
            <span className="inline-flex items-center gap-0.5 pl-1" aria-hidden="true">
              <span className="bcs-typing-dot size-1 rounded-full bg-[#0066ff] dark:bg-sky-300" />
              <span className="bcs-typing-dot size-1 rounded-full bg-[#0066ff] dark:bg-sky-300 [animation-delay:180ms]" />
              <span className="bcs-typing-dot size-1 rounded-full bg-[#0066ff] dark:bg-sky-300 [animation-delay:360ms]" />
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-44 w-full flex-col justify-between overflow-hidden rounded-[8px] border border-slate-200/80 bg-gradient-to-br from-[#f2f7ff] via-white to-[#e6f0ff] p-4 dark:border-sky-400/20 dark:from-[#07193a] dark:via-[#0b234f] dark:to-[#05122b]">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#004181] dark:text-sky-300">
          Evidence Vault · Dossier
        </span>
        <span className="font-mono text-[10px] font-bold text-slate-500 dark:text-sky-200/80">
          CASE #BCS-4092
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[
          { label: "SHA-256", sub: "Sealed", delay: "0ms" },
          { label: "Evidence", sub: "Verified", delay: "900ms" },
          { label: "CERT Pack", sub: "Ready", delay: "1800ms" },
        ].map((item) => (
          <div
            key={item.label}
            style={{ animationDelay: item.delay }}
            className="bcs-check-pulse flex flex-col items-center justify-center rounded-[8px] border border-[#0066ff]/15 bg-white/90 px-2 py-3 text-center shadow-xs dark:border-sky-400/20 dark:bg-[#0d2859]/80"
          >
            <span className="grid size-6 place-items-center rounded-full bg-[#0066ff]/12 text-[11px] font-bold text-[#0052cc] dark:bg-sky-400/20 dark:text-sky-300">
              ✓
            </span>
            <span className="mt-1.5 text-[11px] font-bold text-slate-900 dark:text-white">
              {item.label}
            </span>
            <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
              {item.sub}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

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
        className="pointer-events-none absolute -right-32 top-1/4 size-[28rem] rounded-full bg-[#0066ff]/8 dark:bg-brand-blue/18 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 bottom-10 size-80 rounded-full bg-sky-400/10 dark:bg-sky-400/12 blur-3xl"
      />

      <div className="relative z-10 mx-auto max-w-[88rem] px-0 sm:px-2 lg:px-6">
        <Reveal>
          <div className="flex flex-col gap-3">
            <span className="bcs-pill-badge w-fit">
              <span className="tabular-nums text-[#0066ff] dark:text-sky-300">01</span>
              <span>Core Capabilities</span>
            </span>
            <h2 className="font-display text-3xl font-extrabold text-slate-950 dark:text-white sm:text-4xl lg:text-[2.75rem] tracking-tight">
              {t.what.title}
            </h2>
          </div>
        </Reveal>

        <ul className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {ORDER.map((key, idx) => {
            const meta = META[key];
            const stepNum = String(idx + 1).padStart(2, "0");
            const dir = idx % 2 === 0 ? "left" : "right";

            const inner = (
              <div className="relative z-10 flex h-full flex-col justify-between gap-5">
                <FeatureVisual feature={key} />

                <div className="space-y-2 px-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0052cc] dark:text-sky-300">
                      {stepNum} · {meta.tag}
                    </span>
                    <span
                      aria-hidden="true"
                      className="inline-flex size-7 items-center justify-center rounded-[8px] border border-slate-200/80 bg-white/80 text-slate-700 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:border-[#0066ff]/40 group-hover:text-[#0066ff] dark:border-sky-400/20 dark:bg-white/5 dark:text-sky-200"
                    >
                      ↗
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white group-hover:text-[#004181] dark:group-hover:text-sky-300 transition-colors">
                    {t.what.cards[key].title}
                  </h3>
                  <p className="text-[15px] sm:text-[16px] leading-relaxed text-slate-600 dark:text-slate-300">
                    {t.what.cards[key].body}
                  </p>
                </div>
              </div>
            );

            return (
              <li key={key} className={`${meta.span}`}>
                <Reveal delayMs={idx * 110} direction={dir} className="h-full">
                  <KineticCard className="group h-full p-5 sm:p-6">
                    {key === "help" ? (
                      <OpenChatButton className="block h-full w-full text-left rounded-[8px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-lime">
                        {inner}
                      </OpenChatButton>
                    ) : (
                      <Link
                        href={meta.href ?? "/triage"}
                        className="block h-full rounded-[8px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-lime"
                      >
                        {inner}
                      </Link>
                    )}
                  </KineticCard>
                </Reveal>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
