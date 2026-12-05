"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Global scroll-motion orchestrator & route transition handler.
 * - Renders a luminous DarkBlue top scroll-progress bar on every page.
 * - Triggers a smooth entrance transition whenever navigating to a new route.
 * - Automatically choreographs scroll-reveal animations on <section>, <article>,
 *   and card containers across all subpages (/learn, /detect, /dashboard, etc.).
 */
export default function MotionOrchestrator() {
  const pathname = usePathname();
  const barRef = useRef<HTMLDivElement>(null);

  // 1. Live top scroll-progress bar
  useEffect(() => {
    let rafId = 0;

    const updateBar = () => {
      const bar = barRef.current;
      if (!bar) return;
      const scrollTop = window.scrollY;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      const progress = docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0;
      bar.style.transform = `scaleX(${progress})`;
    };

    const onScroll = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateBar);
    };

    updateBar();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [pathname]);

  // 2. Smooth route entrance + automatic scroll choreography on all subpages
  useEffect(() => {
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (prefersReduced) return;

    const main = document.querySelector("main");
    if (!main) return;

    // Trigger crisp route entrance animation on <main>
    main.classList.remove("bcs-route-enter");
    // Force reflow so switching routes replays the smooth entrance
    void main.getBoundingClientRect();
    main.classList.add("bcs-route-enter");

    // On subpages (everything outside the homepage which already uses <Reveal>),
    // automatically scroll-animate sections, articles, forms, and grid items.
    if (pathname === "/") return;

    const targets = Array.from(
      main.querySelectorAll<HTMLElement>(
        "section, article, form, [data-bcs-reveal], ul > li, ol > li",
      ),
    ).filter((el) => {
      // Skip tiny inline/nav elements or already-managed elements
      if (el.closest("[data-bcs-no-reveal]") || el.offsetHeight < 44) {
        return false;
      }
      return true;
    });

    const viewportH = window.innerHeight;

    targets.forEach((el, index) => {
      const rect = el.getBoundingClientRect();
      // Elements already visible above the fold get a quick staggered intro
      if (rect.top < viewportH * 0.92) {
        el.style.setProperty("--bcs-delay", `${Math.min(index, 6) * 55}ms`);
        el.classList.add("bcs-scroll-item", "bcs-scroll-visible");
      } else {
        el.style.setProperty("--bcs-delay", `${(index % 4) * 70}ms`);
        el.classList.add("bcs-scroll-item");
      }
    });

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("bcs-scroll-visible");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.1, rootMargin: "0px 0px -45px 0px" },
    );

    targets.forEach((el) => {
      if (!el.classList.contains("bcs-scroll-visible")) {
        observer.observe(el);
      }
    });

    return () => observer.disconnect();
  }, [pathname]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] bg-transparent"
    >
      <div
        ref={barRef}
        style={{ transform: "scaleX(0)" }}
        className="h-full w-full origin-left bg-gradient-to-r from-[#00357a] via-[#0066ff] to-sky-400 shadow-[0_0_12px_rgba(0,102,255,0.75)] dark:from-[#0066ff] dark:via-sky-400 dark:to-cyan-300 dark:shadow-[0_0_14px_rgba(56,189,248,0.85)] transition-transform duration-100 ease-out"
      />
    </div>
  );
}
