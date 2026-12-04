import CommunityAlertsFeed from "@/components/CommunityAlertsFeed";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnHero from "@/components/LearnHero";

export default function AlertsPage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#d8e1eb] text-slate-900 dark:bg-[#001433] dark:text-white pt-24 pb-24 px-4 sm:px-8 transition-colors duration-300">
        <div className="mx-auto max-w-7xl space-y-10">
          <LearnHero
            eyebrow="Community Alerts"
            title="Active scam & phishing advisories"
            subtitle="Public, non-PII warnings about trending Mobile Money lures, lookalike domains, and account hijacking tactics."
          />
          <CommunityAlertsFeed />
        </div>
      </main>
      <Footer />
    </>
  );
}
