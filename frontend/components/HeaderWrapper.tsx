"use client";

import { useEffect, useState } from "react";

export default function HeaderWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 10);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 w-full transition-all duration-300 backdrop-blur-2xl border-b ${
        scrolled
          ? "border-slate-200/80 bg-white/82 py-3 shadow-[0_10px_32px_-16px_rgba(15,23,42,0.14)] dark:border-sky-400/15 dark:bg-[#030b1c]/88 dark:shadow-[0_12px_36px_-14px_rgba(0,0,0,0.75)] sm:py-3.5"
          : "border-transparent bg-white/45 py-4.5 dark:border-white/5 dark:bg-[#030b1c]/50 sm:py-5"
      }`}
    >
      {children}
    </header>
  );
}
