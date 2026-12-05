"use client";

import { useEffect, useRef, useState } from "react";

export default function Reveal({
  children,
  delayMs = 0,
  className = "",
}: {
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold: 0.06, rootMargin: "0px 0px -30px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={delayMs ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`transition-[transform,opacity,filter] duration-800 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform ${
        shown
          ? "translate-y-0 scale-100 opacity-100 blur-0"
          : "motion-safe:translate-y-8 motion-safe:scale-[0.97] motion-safe:opacity-0 motion-safe:blur-[4px]"
      } ${className}`}
    >
      {children}
    </div>
  );
}
