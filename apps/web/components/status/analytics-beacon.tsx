"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";

export function AnalyticsBeacon({
  url,
  websiteId,
  tracker,
  recorder,
}: {
  url: string;
  websiteId: string;
  tracker: boolean;
  recorder: boolean;
}) {
  const pathname = usePathname() ?? "";
  if (!url || !websiteId || pathname.startsWith("/admin")) return null;
  return (
    <>
      {tracker ? (
        <Script
          id="umami-analytics"
          src={`${url}/script.js`}
          strategy="afterInteractive"
          data-website-id={websiteId}
        />
      ) : null}
      {tracker && recorder ? (
        <Script
          id="umami-recorder"
          src={`${url}/recorder.js`}
          strategy="afterInteractive"
          data-website-id={websiteId}
        />
      ) : null}
    </>
  );
}
