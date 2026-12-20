import type { SiteFooterLink } from "@/lib/brand";
import { cn } from "@/lib/utils";

export function SiteFooter({
  text,
  links,
  className,
}: {
  text: string;
  links: SiteFooterLink[];
  className?: string;
}) {
  if (!text && links.length === 0) return null;
  return (
    <footer className="mt-auto border-t border-border">
      <div
        className={cn(
          "flex w-full flex-col gap-3 wrap-anywhere px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-baseline sm:justify-between",
          className,
        )}
      >
        {text ? <p className="max-w-prose">{text}</p> : <span />}
        {links.length > 0 ? (
          <ul className="flex flex-wrap gap-x-4 gap-y-2">
            {links.map((link) => (
              <li key={`${link.text}\0${link.url}`}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 underline-offset-4 hover:text-foreground hover:underline"
                >
                  {link.iconUrl ? (
                    // 图标是外链，主机不固定。
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={link.iconUrl}
                      alt=""
                      width={16}
                      height={16}
                      referrerPolicy="no-referrer"
                      className="size-4 shrink-0 object-contain"
                    />
                  ) : null}
                  {link.text}
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </footer>
  );
}
