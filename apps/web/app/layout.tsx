import type { CSSProperties, ReactNode } from "react";
import type { Metadata } from "next";
import { Instrument_Sans, Martian_Mono, Noto_Sans_SC } from "next/font/google";
import { headers } from "next/headers";
import Script from "next/script";
import { AnalyticsBeacon } from "@/components/status/analytics-beacon";
import { MaintenanceScreen } from "@/components/status/maintenance";
import { TooltipProvider } from "@/components/ui/tooltip";
import { siteMaintenanceMessage } from "@check-cx/domain";
import { umamiTracker } from "@/lib/umami-analytics";
import { isPublicMaintenancePath } from "@/lib/maintenance";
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

export async function generateMetadata(): Promise<Metadata> {
  const site = await readSite();
  const path = (await headers()).get("x-pathname") ?? "";
  const maintenance = site.maintenanceEnabled && isPublicMaintenancePath(path);
  return {
    title: maintenance ? `维护中 · ${site.title}` : site.title,
    description: maintenance ? siteMaintenanceMessage(site.maintenanceMessage) : site.description || undefined,
    icons: site.faviconHref ? { icon: site.faviconHref } : undefined,
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const site = await readSite();
  const headerStore = await headers();
  const path = headerStore.get("x-pathname") ?? "";
  const maintenance = site.maintenanceEnabled && isPublicMaintenancePath(path);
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
        <TooltipProvider delayDuration={200}>
          {maintenance ? (
            <MaintenanceScreen title={site.title} logoSrc={site.logoSrc} message={site.maintenanceMessage} />
          ) : children}
        </TooltipProvider>
        <AnalyticsBeacon {...(await umamiTracker()) ?? { url: "", websiteId: "", tracker: false, recorder: false }} />
      </body>
    </html>
  );
}
