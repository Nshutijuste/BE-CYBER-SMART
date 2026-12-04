import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnHero from "@/components/LearnHero";
import TrendsDashboard from "@/components/TrendsDashboard";

export default function InsightsPage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#d8e1eb] text-slate-900 dark:bg-[#001433] dark:text-white pt-24 pb-24 px-4 sm:px-8 transition-colors duration-300">
        <div className="mx-auto max-w-7xl space-y-10">
          <LearnHero
            eyebrow="Anonymised Trends"
            title="Scam & phishing trends dashboard"
            subtitle="Aggregated, zero-PII insight into top scam categories and delivery channels across Rwanda."
          />
          <TrendsDashboard />
        </div>
      </main>
      <Footer />
    </>
  );
}
