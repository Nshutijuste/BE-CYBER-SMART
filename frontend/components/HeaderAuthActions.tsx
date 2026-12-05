"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getJson, postJson } from "@/lib/api";

export default function HeaderAuthActions({
  loginLabel,
  registerLabel,
  logoutLabel,
  accountLabel,
}: {
  loginLabel: string;
  registerLabel: string;
  logoutLabel: string;
  accountLabel: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [signedIn, setSignedIn] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;
    const check = () => {
      getJson("/me")
        .then(() => {
          if (active) setSignedIn(true);
        })
        .catch(() => {
          if (active) setSignedIn(false);
        });
    };

    check();
    window.addEventListener("bcs-auth-changed", check);
    return () => {
      active = false;
      window.removeEventListener("bcs-auth-changed", check);
    };
  }, [pathname]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await postJson("/auth/logout").catch(() => undefined);
      setSignedIn(false);
      window.dispatchEvent(new Event("bcs-auth-changed"));
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  if (signedIn) {
    return (
      <>
        <Link
          href="/account"
          className="hidden whitespace-nowrap rounded-full px-3.5 py-2 text-[14px] xl:text-[15px] font-semibold text-slate-700 hover:bg-slate-900/5 hover:text-[#004181] dark:text-slate-200 dark:hover:bg-white/8 dark:hover:text-white transition-all lg:inline-block"
        >
          {accountLabel}
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="hidden whitespace-nowrap bcs-btn-primary bcs-sheen !rounded-full px-5 py-2 text-[14px] xl:text-[15px] disabled:opacity-60 lg:inline-block"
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
        className="hidden whitespace-nowrap rounded-full px-3.5 py-2 text-[14px] xl:text-[15px] font-semibold text-slate-700 hover:bg-slate-900/5 hover:text-[#004181] dark:text-slate-200 dark:hover:bg-white/8 dark:hover:text-white transition-all lg:inline-block"
      >
        {loginLabel}
      </Link>
      <Link
        href="/register"
        className="hidden whitespace-nowrap bcs-btn-primary bcs-sheen !rounded-full px-5 py-2 text-[14px] xl:text-[15px] lg:inline-block"
      >
        {registerLabel}
      </Link>
    </>
  );
}
