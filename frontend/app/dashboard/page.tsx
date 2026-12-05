import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnHero from "@/components/LearnHero";
import SubscriberDashboard from "@/components/SubscriberDashboard";

export default function DashboardPage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bcs-page-bg text-slate-900 dark:text-white pt-24 pb-24 px-4 sm:px-8 transition-colors duration-300">
        <div className="mx-auto max-w-7xl space-y-10">
          <LearnHero
            eyebrow="Subscriber Dashboard"
            title="Your safety & case hub"
            subtitle="Review your submitted scam reports, download evidence PDFs, and launch detection or breach checks."
          />
          <SubscriberDashboard />
        </div>
      </main>
      <Footer />
    </>
  );
}
