const ITEMS = [
  "Phishing & URL Radar",
  "Breach Exposure Check",
  "AI Incident Triage",
  "Evidence Vault & CERT Pack",
  "Institution Sender Registry",
  "Interactive Scam Drills",
  "Multi-Language Defense",
  "Zero-Trust Cyber Guidance",
];

export default function FlowMarquee() {
  return (
    <div
      aria-label="Platform capabilities"
      className="relative overflow-hidden border-y border-slate-200/80 bg-white/90 py-4 dark:border-sky-400/15 dark:bg-[#040e24]/90 backdrop-blur-md transition-colors duration-300"
    >
      <div className="bcs-marquee-mask mx-auto max-w-[100vw] overflow-hidden">
        <div className="bcs-marquee-track flex w-max items-center gap-4">
          {[...ITEMS, ...ITEMS].map((item, idx) => (
            <div
              key={`${item}-${idx}`}
              className="inline-flex items-center gap-2.5 rounded-[2px] border border-slate-200/90 bg-[#f7faff] px-4 py-1.5 text-[13px] font-semibold tracking-tight text-slate-700 shadow-2xs dark:border-sky-400/20 dark:bg-[#091c3e]/80 dark:text-sky-100"
            >
              <span className="size-1.5 rounded-full bg-[#0066ff] dark:bg-sky-400" />
              <span className="whitespace-nowrap">{item}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
