import Link from "next/link";

export default function BackToFeaturesLink({
  href = "/#what",
  label = "Back to What you can do",
}: {
  href?: string;
  label?: string;
}) {
  return (
    <div className="pt-2">
      <Link
        href={href}
        className="group bcs-btn-secondary inline-flex items-center gap-2 px-4 py-2 text-[13.5px] font-bold"
      >
        <span
          aria-hidden="true"
          className="transition-transform duration-200 group-hover:-translate-x-1"
        >
          ←
        </span>
        <span>{label}</span>
      </Link>
    </div>
  );
}
