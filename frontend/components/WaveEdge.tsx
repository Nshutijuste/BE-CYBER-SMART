export default function WaveEdge() {
  return (
    <svg
      className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full md:h-40"
      viewBox="0 0 1440 160"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0 74 C 240 134, 520 134, 760 84 S 1220 4, 1440 64"
        fill="none"
        stroke="#0066ff"
        strokeWidth="4.5"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        className="opacity-70 dark:stroke-[#38bdf8]"
        style={{ filter: "drop-shadow(0 0 12px rgba(0, 102, 255, 0.5))" }}
      />
      <path
        d="M0 100 C 240 150, 520 150, 760 106 S 1220 30, 1440 86 L1440 160 L0 160 Z"
        className="fill-white dark:fill-[#030b1c] transition-colors duration-300"
      />
    </svg>
  );
}
