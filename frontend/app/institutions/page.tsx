import Footer from "@/components/Footer";
import Header from "@/components/Header";
import InstitutionPortal from "@/components/InstitutionPortal";
import LearnHero from "@/components/LearnHero";

export default function InstitutionsPage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#d8e1eb] text-slate-900 dark:bg-[#001433] dark:text-white pt-24 pb-24 px-4 sm:px-8 transition-colors duration-300">
        <div className="mx-auto max-w-7xl space-y-10">
          <LearnHero
            eyebrow="Institutions & Trust"
            title="Verified sender registry & domain proof"
            subtitle="Verify whether a bank, telco, or public service sender is authentic—or register your institution with DNS TXT domain proof."
          />
          <InstitutionPortal />
        </div>
      </main>
      <Footer />
    </>
  );
}
