import CommunityAlertsFeed from "@/components/CommunityAlertsFeed";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnHero from "@/components/LearnHero";

export default function AlertsPage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bcs-page-bg text-slate-900 dark:text-white pt-24 pb-24 px-4 sm:px-8 transition-colors duration-300">
        <div className="mx-auto max-w-7xl space-y-10">
          <LearnHero
            eyebrow="Security & Community Alerts"
            title="Live incidents, system warnings & scam advisories"
            subtitle="Public scam advisories for citizens, plus real-time client trouble, brand impersonation, and system security alerts for authorized operators."
          />
          <CommunityAlertsFeed />
        </div>
      </main>
      <Footer />
    </>
  );
}
