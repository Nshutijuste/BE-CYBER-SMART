import { cookies } from "next/headers";
import HeaderAuthActions from "@/components/HeaderAuthActions";
import HeaderNav from "@/components/HeaderNav";
import HeaderWrapper from "@/components/HeaderWrapper";
import LanguageMenu from "@/components/LanguageMenu";
import Logo from "@/components/Logo";
import LogoHomeLink from "@/components/LogoHomeLink";
import MobileMenu from "@/components/MobileMenu";
import ThemeToggle from "@/components/ThemeToggle";
import { getDictionary } from "@/i18n/server";

async function resolveInitialRole(): Promise<string | null> {
  try {
    const store = await cookies();
    const access = store.get("access_token")?.value;
    if (!access) return null;
    const api = process.env.API_ORIGIN ?? "http://127.0.0.1:8001";
    const res = await fetch(`${api}/api/v1/me`, {
      headers: { Cookie: `access_token=${access}` },
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { role?: string };
    return typeof data.role === "string" ? data.role : null;
  } catch {
    return null;
  }
}

export default async function Header() {
  const [{ locale, t }, initialRole] = await Promise.all([
    getDictionary(),
    resolveInitialRole(),
  ]);
  const links = [
    { href: "/learn", label: t.nav.learn },
    { href: "/#what", label: t.nav.what },
    { href: "/#how", label: t.nav.how },
    { href: "/#rule", label: t.nav.rule },
  ];

  return (
    <HeaderWrapper>
      <div className="mx-auto flex max-w-[88rem] items-center justify-between gap-2 sm:gap-5 px-4 sm:px-8 lg:px-10">
        <LogoHomeLink>
          <Logo size={38} />
        </LogoHomeLink>

        <HeaderNav links={links} menuLabel={t.nav.menu} initialRole={initialRole} />

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <HeaderAuthActions
            loginLabel={t.login.navLogin}
            registerLabel={t.login.navRegister}
            logoutLabel={t.account.logOut}
            accountLabel={t.account.title}
            initialRole={initialRole}
          />
          <LanguageMenu current={locale} label={t.header.changeLanguage} />
          <ThemeToggle />
          <MobileMenu
            links={links}
            authLinks={[
              { href: "/login", label: t.login.navLogin },
              { href: "/register", label: t.login.navRegister, primary: true },
            ]}
            label={t.nav.menu}
            initialRole={initialRole}
          />
        </div>
      </div>
    </HeaderWrapper>
  );
}
