"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getJson } from "@/lib/api";
import {
  type NavLink,
  getCachedRole,
  navLinksForRole,
  setCachedRole,
} from "@/lib/roleNav";

export default function HeaderNav({
  links,
  menuLabel,
  initialRole = null,
}: {
  links: NavLink[];
  menuLabel: string;
  initialRole?: string | null;
}) {
  const pathname = usePathname();
  const [activeHash, setActiveHash] = useState<string>("");
  const [role, setRole] = useState<string | null>(() => {
    const cached = getCachedRole();
    return initialRole ?? (cached !== undefined ? cached : null);
  });

  useEffect(() => {
    let active = true;
    const sync = () => {
      getJson<{ role: string }>("/me")
        .then((me) => {
          setCachedRole(me.role);
          if (active) setRole(me.role);
        })
        .catch(() => {
          setCachedRole(null);
          if (active) setRole(null);
        });
    };
    if (initialRole !== null) {
      setCachedRole(initialRole);
    } else if (getCachedRole() === undefined) {
      sync();
    }
    window.addEventListener("bcs-auth-changed", sync);
    return () => {
      active = false;
      window.removeEventListener("bcs-auth-changed", sync);
    };
  }, [initialRole]);

  const visibleLinks = navLinksForRole(role, links);

  useEffect(() => {
    if (pathname !== "/") {
      return;
    }

    const sectionIds = ["what", "how", "rule"];
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (elements.length === 0) return;

    const onScroll = () => {
      if (window.scrollY < 260) {
        setActiveHash("");
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target.id) {
          setActiveHash(`#${visible[0].target.id}`);
        }
      },
      { rootMargin: "-25% 0px -55% 0px", threshold: [0.1, 0.35, 0.6] },
    );

    elements.forEach((el) => observer.observe(el));
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, [pathname]);

  const isActive = (href: string) => {
    if (href.startsWith("/#")) {
      const hash = href.slice(1);
      return pathname === "/" && activeHash === hash;
    }
    if (href === "/learn") {
      return pathname === "/learn" || pathname.startsWith("/learn/");
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <nav
      aria-label={menuLabel}
      className="hidden items-center gap-1 rounded-full border border-slate-400/50 bg-white/95 p-1.5 shadow-[0_8px_22px_-8px_rgba(0,41,102,0.18),0_2px_8px_-2px_rgba(15,23,42,0.1)] backdrop-blur-md dark:border-sky-400/22 dark:bg-[#081736]/85 dark:shadow-[0_10px_26px_-10px_rgba(0,0,0,0.65)] lg:flex"
    >
      {visibleLinks.map((l) => {
        const active = isActive(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`shrink-0 whitespace-nowrap rounded-full px-3 xl:px-4 py-2 text-[13.5px] xl:text-[14px] font-semibold transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-lime ${
              active
                ? "bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-sm shadow-[#0066ff]/30 dark:from-[#0052cc] dark:to-[#0066ff] dark:text-white dark:ring-1 dark:ring-sky-300/40 dark:shadow-[0_0_18px_rgba(56,189,248,0.3)]"
                : "text-slate-700 hover:bg-[#0066ff]/8 hover:text-[#004181] dark:text-slate-200 dark:hover:bg-sky-400/12 dark:hover:text-white"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
