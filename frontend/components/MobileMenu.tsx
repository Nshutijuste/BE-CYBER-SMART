"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getJson } from "@/lib/api";
import {
  type NavLink,
  getCachedRole,
  navLinksForRole,
  roleLabel,
  setCachedRole,
} from "@/lib/roleNav";

type AuthLink = { href: string; label: string; primary?: boolean };

export default function MobileMenu({
  links,
  authLinks,
  label,
  initialRole = null,
}: {
  links: NavLink[];
  authLinks?: AuthLink[];
  label: string;
  initialRole?: string | null;
}) {
  const [open, setOpen] = useState(false);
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
  const visibleAuthLinks: AuthLink[] | undefined = role
    ? [{ href: "/account", label: roleLabel(role, "Account"), primary: true }]
    : authLinks;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls="mobile-menu"
        onClick={() => setOpen(!open)}
        className="inline-flex h-9 w-9 sm:h-10 sm:w-auto items-center justify-center sm:gap-2 rounded-[8px] border border-slate-300 bg-white dark:border-white/20 dark:bg-white/10 px-0 sm:px-3 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white shadow-xs hover:bg-slate-100 dark:hover:bg-white/20 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-lime shrink-0"
      >
        <svg
          viewBox="0 0 24 24"
          className="size-5 text-slate-900 dark:text-white"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {open ? (
            <path d="M6 6l12 12M18 6L6 18" />
          ) : (
            <>
              <line x1="4" y1="6" x2="20" y2="6" />
              <line x1="4" y1="12" x2="20" y2="12" />
              <line x1="4" y1="18" x2="20" y2="18" />
            </>
          )}
        </svg>
        <span className="hidden sm:inline">{label}</span>
      </button>
      {open && (
        <nav
          id="mobile-menu"
          aria-label={label}
          className="absolute inset-x-4 top-full z-20 mt-2 rounded-[8px] border border-slate-200 bg-white/95 text-slate-900 dark:border-white/15 dark:bg-[#000e24]/95 dark:text-white p-3 shadow-2xl backdrop-blur-xl"
        >
          <ul className="space-y-1">
            {visibleLinks.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-[8px] px-4 py-2.5 text-base font-semibold text-slate-700 hover:bg-slate-100 hover:text-[#004181] dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-brand-lime transition-colors focus-visible:outline-2 focus-visible:outline-brand-lime"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          {visibleAuthLinks && visibleAuthLinks.length > 0 && (
            <div className="mt-3 border-t border-slate-200 dark:border-white/10 pt-3 flex flex-col gap-2">
              {visibleAuthLinks.map((a) => (
                <Link
                  key={a.href}
                  href={a.href}
                  onClick={() => setOpen(false)}
                  className={
                    a.primary
                      ? "flex items-center justify-center rounded-[8px] bg-[#004181] hover:bg-[#003466] text-white px-4 py-2.5 text-base font-bold shadow-sm transition-colors"
                      : "flex items-center justify-center rounded-[8px] border border-slate-300/80 bg-white dark:border-white/15 dark:bg-white/5 px-4 py-2 text-base font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10 transition-colors"
                  }
                >
                  {a.label}
                </Link>
              ))}
            </div>
          )}
        </nav>
      )}
    </div>
  );
}