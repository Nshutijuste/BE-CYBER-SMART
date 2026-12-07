"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const RADIUS = 20;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function ScrollToTopButton() {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const update = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0;
      setProgress(pct);
      setVisible(scrollTop > 120);
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  const strokeDashoffset = CIRCUMFERENCE * (1 - progress);
  const percent = Math.round(progress * 100);

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="Scroll back to top"
      title={`Back to top (${percent}%)`}
      className={`group fixed right-6 z-50 flex h-[52px] w-[52px] cursor-pointer items-center justify-center rounded-[8px] border border-slate-300/90 bg-white/95 text-[#00357a] shadow-[0_14px_30px_-8px_rgba(0,41,102,0.32),0_4px_10px_-3px_rgba(15,23,42,0.14)] backdrop-blur-md transition-all duration-300 hover:-translate-y-1 hover:border-[#0066ff] hover:text-[#0066ff] dark:border-sky-400/35 dark:bg-[#081736]/92 dark:text-sky-200 dark:shadow-[0_16px_36px_-8px_rgba(0,0,0,0.85),0_0_20px_rgba(56,189,248,0.22)] dark:hover:border-sky-300 dark:hover:text-white ${
        isHome ? "bottom-[116px]" : "bottom-6"
      } ${
        visible
          ? "opacity-100 translate-y-0 scale-100"
          : "pointer-events-none opacity-0 translate-y-4 scale-90"
      }`}
    >
      {/* Live circular scroll-progress ring */}
      <svg
        viewBox="0 0 48 48"
        className="pointer-events-none absolute inset-0 size-full -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="24"
          cy="24"
          r={RADIUS}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          className="opacity-15"
        />
        <circle
          cx="24"
          cy="24"
          r={RADIUS}
          fill="none"
          stroke="url(#bcs-scroll-grad)"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={strokeDashoffset}
          className="transition-[stroke-dashoffset] duration-150 ease-out"
        />
        <defs>
          <linearGradient id="bcs-scroll-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0066ff" />
            <stop offset="100%" stopColor="#4db814" />
          </linearGradient>
        </defs>
      </svg>

      {/* Up chevron with hover lift */}
      <svg
        viewBox="0 0 24 24"
        className="relative z-10 size-5 transition-transform duration-200 group-hover:-translate-y-0.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M18 15l-6-6-6 6" />
      </svg>

      {/* Floating hover tooltip */}
      <span className="pointer-events-none absolute right-full mr-2.5 whitespace-nowrap rounded-[8px] border border-slate-200 bg-slate-900 px-2.5 py-1 text-[12px] font-bold text-white opacity-0 shadow-lg transition-all duration-200 group-hover:opacity-100 dark:border-sky-400/30 dark:bg-[#030B1C] dark:text-sky-100">
        Top · {percent}%
      </span>
    </button>
  );
}
