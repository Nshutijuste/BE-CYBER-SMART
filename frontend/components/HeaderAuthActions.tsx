"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getJson, postJson } from "@/lib/api";
import { getCachedRole, roleLabel, setCachedRole } from "@/lib/roleNav";

export default function HeaderAuthActions({
  loginLabel,
  registerLabel,
  logoutLabel,
  accountLabel,
  initialRole = null,
}: {
  loginLabel: string;
  registerLabel: string;
  logoutLabel: string;
  accountLabel: string;
  initialRole?: string | null;
}) {
  const router = useRouter();
  const [role, setRole] = useState<string | null>(() => {
    const cached = getCachedRole();
    return initialRole ?? (cached !== undefined ? cached : null);
  });
  const [loggingOut, setLoggingOut] = useState(false);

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

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await postJson("/auth/logout").catch(() => undefined);
      setCachedRole(null);
      setRole(null);
      window.dispatchEvent(new Event("bcs-auth-changed"));
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  if (role) {
    return (
      <>
        <Link
          href="/account"
          title={accountLabel}
          className="hidden whitespace-nowrap items-center gap-2 rounded-full border border-slate-300/80 bg-white/90 px-4 py-2 text-[14px] font-bold text-[#00357a] hover:border-[#0066ff]/50 hover:bg-[#0066ff]/8 dark:border-sky-400/25 dark:bg-[#081736]/90 dark:text-sky-200 dark:hover:border-sky-300/45 dark:hover:bg-sky-400/15 transition-all lg:inline-flex"
        >
          <span className="size-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]" aria-hidden="true" />
          {roleLabel(role, accountLabel)}
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="hidden whitespace-nowrap bcs-btn-primary bcs-sheen !rounded-full px-6 py-2.5 text-[15px] disabled:opacity-60 lg:inline-block"
        >
          {logoutLabel}
        </button>
      </>
    );
  }

  return (
    <>
      <Link
        href="/login"
        className="hidden whitespace-nowrap rounded-full px-4 py-2.5 text-[15px] font-semibold text-slate-700 hover:bg-slate-900/5 hover:text-[#004181] dark:text-slate-200 dark:hover:bg-white/8 dark:hover:text-white transition-all lg:inline-block"
      >
        {loginLabel}
      </Link>
      <Link
        href="/register"
        className="hidden whitespace-nowrap bcs-btn-primary bcs-sheen !rounded-full px-6 py-2.5 text-[15px] lg:inline-block"
      >
        {registerLabel}
      </Link>
    </>
  );
}
