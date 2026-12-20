"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";

export function AnalyticsBeacon({ token }: { token: string }) {
  const pathname = usePathname() ?? "";
  if (!token || pathname.startsWith("/admin")) return null;
  return (
    <Script
      id="cf-web-analytics"
      src="https://static.cloudflareinsights.com/beacon.min.js"
      strategy="afterInteractive"
      type="module"
      data-cf-beacon={JSON.stringify({ token })}
    />
  );
}
