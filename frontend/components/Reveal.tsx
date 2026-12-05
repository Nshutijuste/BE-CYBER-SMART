"use client";

import { useEffect, useRef, useState } from "react";

type Direction = "up" | "left" | "right";

const HIDDEN_TRANSFORM: Record<Direction, string> = {
  up: "motion-safe:translate-y-14 motion-safe:scale-[0.94]",
  left: "motion-safe:-translate-x-10 motion-safe:translate-y-6 motion-safe:scale-[0.95]",
  right: "motion-safe:translate-x-10 motion-safe:translate-y-6 motion-safe:scale-[0.95]",
};

export default function Reveal({
  children,
  delayMs = 0,
  direction = "up",
  className = "",
}: {
  children: React.ReactNode;
  delayMs?: number;
  direction?: Direction;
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
      { threshold: 0.14, rootMargin: "0px 0px -60px 0px" },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={delayMs ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`transition-[transform,opacity,filter] duration-900 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform ${
        shown
          ? "translate-x-0 translate-y-0 scale-100 opacity-100 blur-0"
          : `${HIDDEN_TRANSFORM[direction]} motion-safe:opacity-0 motion-safe:blur-[6px]`
      } ${className}`}
    >
      {children}
    </div>
  );
}
