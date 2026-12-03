"use client";

import { type ReactNode, useEffect, useRef } from "react";

export default function ScrollFocusCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    let rafId = 0;

    const update = () => {
      rafId = 0;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const center = rect.top + rect.height * 0.45;
      // 1 at comfortable reading zone (20%..78% of viewport), tapering smoothly near edges
      const dist = Math.max(0, Math.abs(center - vh * 0.52) - vh * 0.22);
      const norm = Math.min(1, dist / (vh * 0.48));
      const scale = 1 - norm * 0.035;
      const y = norm * 12;
      const opacity = 1 - norm * 0.24;

      el.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      el.style.opacity = opacity.toFixed(3);
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={`will-change-transform transition-[transform,opacity] duration-200 ease-out ${className}`}
    >
      {children}
    </div>
  );
}
