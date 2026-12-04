import BreachChecker from "@/components/BreachChecker";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnHero from "@/components/LearnHero";

export default function BreachPage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#d8e1eb] text-slate-900 dark:bg-[#001433] dark:text-white pt-24 pb-24 px-4 sm:px-8 transition-colors duration-300">
        <div className="mx-auto max-w-7xl space-y-10">
          <LearnHero
            eyebrow="Breach Check"
            title="Zero-storage breach check"
            subtitle="Check if a password was exposed in known data leaks using 5-character k-anonymity, or review email breach hygiene—with zero data stored."
          />
          <BreachChecker />
        </div>
      </main>
      <Footer />
    </>
  );
}
