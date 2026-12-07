import AccountPanel from "@/components/AccountPanel";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnHero from "@/components/LearnHero";
import { getDictionary } from "@/i18n/server";

export default async function AccountPage() {
  const { t } = await getDictionary();
  return (
    <>
      <Header />
      <main className="min-h-screen bcs-page-bg text-slate-900 dark:text-white pt-24 pb-24 px-4 sm:px-8 lg:px-12 transition-colors duration-300">
        <div className="mx-auto max-w-6xl space-y-8">
          <LearnHero
            eyebrow="Account & Access Control"
            title={t.account.title}
            subtitle="Manage your role, 2-step authenticator verification, permissions, and admin role invitation links."
          />
          <AccountPanel text={t.account} />
        </div>
      </main>
      <Footer />
    </>
  );
}
