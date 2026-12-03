"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect } from "react";

const SCROLL_TOP_KEY = "bcs_scroll_home_top";

export default function LogoHomeLink({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname === "/" && window.sessionStorage.getItem(SCROLL_TOP_KEY) === "1") {
      window.sessionStorage.removeItem(SCROLL_TOP_KEY);
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [pathname]);

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (pathname === "/") {
      e.preventDefault();
      if (window.location.hash) {
        window.history.replaceState(null, "", "/");
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    window.sessionStorage.setItem(SCROLL_TOP_KEY, "1");
  };

  return (
    <Link
      href="/"
      scroll={true}
      onClick={handleClick}
      aria-label="Be Cyber Smart"
      className="shrink-0 rounded-[3px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-lime"
    >
      {children}
    </Link>
  );
}
