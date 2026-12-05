import Header from "@/components/Header";
import KineticCard from "@/components/KineticCard";

export default async function AuthShell({
  title,
  subtitle,
  children,
  icon,
}: {
  title: string;
  subtitle?: string;
  mode?: "login" | "register";
  children: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bcs-page-bg text-slate-900 dark:text-white transition-colors duration-300">
      {/* Subtle architectural dot grid overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(#00418116_1px,transparent_1px)] dark:bg-[radial-gradient(#38bdf814_1px,transparent_1px)] [background-size:28px_28px] opacity-75"
      />
      {/* Ambient glow spheres */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 top-1/4 size-[28rem] rounded-full bg-[#0066ff]/10 dark:bg-brand-blue/22 blur-3xl motion-safe:animate-drift"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 bottom-10 size-[28rem] rounded-full bg-sky-400/12 dark:bg-sky-400/15 blur-3xl motion-safe:animate-drift [animation-delay:-7s]"
      />

      <Header />
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 pb-16 pt-28 sm:px-8 sm:pt-32">
        <div className="grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-[2px] border border-slate-200/90 shadow-2xl dark:border-sky-400/20 lg:grid-cols-[1.05fr_1fr]">
          {/* Left DarkBlue Security Showcase Panel */}
          <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#001a42] via-[#002f73] to-[#0047a8] p-10 text-white lg:flex">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(#ffffff1c_1px,transparent_1px)] [background-size:16px_16px] opacity-60"
            />
            {/* Sweeping scanline */}
            <div
              aria-hidden="true"
              className="bcs-scanline pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-transparent via-sky-300/25 to-transparent"
            />

            <div className="relative z-10 space-y-5">
              <span className="inline-flex items-center gap-2 rounded-[2px] border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-sky-100 backdrop-blur-sm">
                <span className="bcs-pulse-dot size-2 rounded-full bg-sky-300 text-sky-300" />
                Zero-Trust Access
              </span>
              <h2 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-white">
                Defend your digital identity with confidence.
              </h2>
              <p className="text-[15px] leading-relaxed text-sky-100/85">
                Access your personal scam scanner, incident evidence vault, breach exposure monitor, and interactive cyber readiness drills from one encrypted workspace.
              </p>
            </div>

            <div className="relative z-10 space-y-3 pt-8">
              {[
                { num: "01", title: "Argon2id + MFA Ready", sub: "Hardened session & credential protection" },
                { num: "02", title: "Real-Time Threat Radar", sub: "Instant SMS, URL & MoMo scam scoring" },
                { num: "03", title: "Private Evidence Vault", sub: "Sealed case reports ready for CERT" },
              ].map((item) => (
                <div
                  key={item.num}
                  className="flex items-start gap-3.5 rounded-[2px] border border-white/15 bg-white/8 p-3.5 backdrop-blur-sm"
                >
                  <span className="font-mono text-[11px] font-bold tabular-nums text-sky-300 pt-0.5">
                    {item.num}
                  </span>
                  <div>
                    <p className="text-[13px] font-bold text-white">{item.title}</p>
                    <p className="text-[12px] text-sky-100/75">{item.sub}</p>
                  </div>
                </div>
              ))}
            </div>
          </aside>

          {/* Right Form Card */}
          <KineticCard className="border-0 p-7 sm:p-10 md:p-11">
            <div className="relative z-10">
              {/* Security Icon */}
              <div className="mb-5 flex size-12 items-center justify-center rounded-[2px] border border-[#0066ff]/20 bg-[#0066ff]/10 text-[#004181] dark:border-sky-400/25 dark:bg-sky-400/12 dark:text-sky-300 shadow-xs">
                {icon ?? (
                  <svg
                    viewBox="0 0 24 24"
                    className="size-6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    <circle cx="12" cy="16" r="1.5" />
                  </svg>
                )}
              </div>

              <div className="mb-7">
                <h1 className="font-display text-2xl sm:text-[28px] font-extrabold tracking-tight text-slate-950 dark:text-white">
                  {title}
                </h1>
                {subtitle && (
                  <p className="mt-1.5 text-[15px] text-slate-600 dark:text-slate-300">
                    {subtitle}
                  </p>
                )}
              </div>

              {children}
            </div>
          </KineticCard>
        </div>
      </main>
    </div>
  );
}
