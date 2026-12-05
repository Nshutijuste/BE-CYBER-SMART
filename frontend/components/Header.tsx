import HeaderAuthActions from "@/components/HeaderAuthActions";
import HeaderNav from "@/components/HeaderNav";
import HeaderWrapper from "@/components/HeaderWrapper";
import LanguageMenu from "@/components/LanguageMenu";
import Logo from "@/components/Logo";
import LogoHomeLink from "@/components/LogoHomeLink";
import MobileMenu from "@/components/MobileMenu";
import ThemeToggle from "@/components/ThemeToggle";
import { getDictionary } from "@/i18n/server";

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
          <HeaderAuthActions
            loginLabel={t.login.navLogin}
            registerLabel={t.login.navRegister}
            logoutLabel={t.account.logOut}
            accountLabel={t.account.title}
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
          />
        </div>
      </div>
    </HeaderWrapper>
  );
}
