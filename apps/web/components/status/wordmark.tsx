import Link from "next/link";
import { DEFAULT_SITE_TITLE } from "@check-cx/domain";

function PenNib() {
  return (
    <svg width="20" height="14" viewBox="0 0 20 14" aria-hidden className="shrink-0 text-foreground">
      <path d="M1 2.2h10.2L15.2 7 11.2 11.8H1V2.2Z" fill="currentColor" />
      <path d="M15 7h3.2" stroke="var(--pen-red)" strokeWidth="1.4" />
      <circle cx="18.4" cy="7" r="1.15" fill="var(--pen-red)" />
    </svg>
  );
}

export function Wordmark({
  title = DEFAULT_SITE_TITLE,
  logoSrc = null,
  href = "/",
}: {
  title?: string;
  logoSrc?: string | null;
  href?: string;
}) {
  return (
    <Link
      href={href}
      className="inline-flex min-w-0 max-w-[9.5rem] items-center gap-2 text-sm font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:max-w-xs"
    >
      {logoSrc ? (
        // 外链主机不固定，next/image 的 remotePatterns 盖不住。
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoSrc} alt="" width={20} height={20} referrerPolicy="no-referrer" className="size-5 shrink-0 object-contain" />
      ) : (
        <PenNib />
      )}
      <span className="truncate">{title}</span>
    </Link>
  );
}
