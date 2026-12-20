import type { CSSProperties, ReactNode } from "react";
import type { Metadata } from "next";
import { Instrument_Sans, Martian_Mono, Noto_Sans_SC } from "next/font/google";
import { headers } from "next/headers";
import Script from "next/script";
import { AnalyticsBeacon } from "@/components/status/analytics-beacon";
import { TooltipProvider } from "@/components/ui/tooltip";
import { beaconTokenForRequest } from "@/lib/cloudflare-analytics";
import { readSite } from "@/lib/site";
import { cn } from "@/lib/utils";
import "./globals.css";

const latin = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-latin",
  display: "swap",
});

const cjk = Noto_Sans_SC({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-cjk",
  display: "swap",
  fallback: ["PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "sans-serif"],
});

const mono = Martian_Mono({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-mono",
  display: "swap",
});

export const dynamic = "force-dynamic";

function requestHost(headerStore: Headers): string {
  return headerStore.get("x-forwarded-host") ?? headerStore.get("host") ?? "";
}

export async function generateMetadata(): Promise<Metadata> {
  const site = await readSite();
  return {
    title: site.title,
    description: site.description || undefined,
    icons: site.faviconHref ? { icon: site.faviconHref } : undefined,
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const site = await readSite();
  const theme: CSSProperties | undefined =
    site.themeColor && site.themeForeground
      ? ({ "--primary": site.themeColor, "--primary-foreground": site.themeForeground } as CSSProperties)
      : undefined;
  return (
    <html
      lang="zh-CN"
      className={cn("font-sans", latin.variable, cjk.variable, mono.variable)}
      style={theme}
      suppressHydrationWarning
    >
      <body>
        <Script id="color-scheme" strategy="beforeInteractive">
          {`try{if(matchMedia("(prefers-color-scheme: dark)").matches)document.documentElement.classList.add("dark")}catch(e){}`}
        </Script>
        <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
        <AnalyticsBeacon token={await beaconTokenForRequest(requestHost(await headers()))} />
      </body>
    </html>
  );
}
