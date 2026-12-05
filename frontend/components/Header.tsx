import HeaderNav from "@/components/HeaderNav";
import HeaderWrapper from "@/components/HeaderWrapper";
import LanguageMenu from "@/components/LanguageMenu";
import Logo from "@/components/Logo";
import LogoHomeLink from "@/components/LogoHomeLink";
import MobileMenu from "@/components/MobileMenu";
import ThemeToggle from "@/components/ThemeToggle";
import { getDictionary } from "@/i18n/server";
import Link from "next/link";

export default async function Header() {
  const { locale, t } = await getDictionary();
  const links = [
    { href: "/learn", label: t.nav.learn },
    { href: "/#what", label: t.nav.what },
    { href: "/#how", label: t.nav.how },
    { href: "/#rule", label: t.nav.rule },
  ];

  return (
    <HeaderWrapper>
      <div className="mx-auto flex max-w-[88rem] items-center justify-between gap-2 sm:gap-6 px-4 sm:px-8 lg:px-12">
        <LogoHomeLink>
          <Logo size={32} />
        </LogoHomeLink>

        <HeaderNav links={links} menuLabel={t.nav.menu} />

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <Link
            href="/login"
            className="hidden rounded-full px-3.5 py-2 text-[15px] font-semibold text-slate-700 hover:bg-slate-900/5 hover:text-[#004181] dark:text-slate-200 dark:hover:bg-white/8 dark:hover:text-white transition-all md:inline-block"
          >
            {t.login.navLogin}
          </Link>
          <Link
            href="/register"
            className="hidden bcs-btn-primary bcs-sheen !rounded-full px-5 py-2 text-[14px] sm:text-[15px] md:inline-block"
          >
            {t.login.navRegister}
          </Link>
          <LanguageMenu current={locale} label={t.header.changeLanguage} />
          <ThemeToggle />
          <MobileMenu
            links={links}
            authLinks={[
              { href: "/login", label: t.login.navLogin },
              { href: "/register", label: t.login.navRegister, primary: true },
            ]}
            label={t.nav.menu}
          />
        </div>
      </div>
    </HeaderWrapper>
  );
}
