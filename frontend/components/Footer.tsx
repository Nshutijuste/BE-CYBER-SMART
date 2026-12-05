import Logo from "@/components/Logo";
import { getDictionary } from "@/i18n/server";

export default async function Footer() {
  const { t } = await getDictionary();

  return (
    <footer className="relative bg-[#f1f6fd] border-t border-slate-200/90 dark:bg-[#020817] dark:border-sky-400/12 px-6 py-12 transition-colors duration-300">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <Logo size={36} />
        <p className="text-[16px] text-slate-600 dark:text-slate-400 font-medium">{t.footer.tagline}</p>
      </div>
    </footer>
  );
}
