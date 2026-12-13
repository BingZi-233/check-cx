import { cache } from "react";
import { getSiteSettings, type SiteSettings } from "@check-cx/db";
import { themeForeground } from "@check-cx/domain";
import type { SiteBrand } from "@/lib/brand";

export interface SiteView extends SiteSettings {
  logoSrc: string | null;
  faviconHref: string | null;
  faviconPreview: string | null;
  themeForeground: string | null;
  brand: SiteBrand;
}

function versioned(path: string, updatedAt: Date): string {
  return `${path}?v=${updatedAt.getTime()}`;
}

export function presentSite(row: SiteSettings): SiteView {
  const logoSrc = row.hasLogo ? versioned("/api/site/logo", row.updatedAt) : row.logoUrl;
  const faviconHref = row.hasFavicon ? versioned("/api/site/favicon", row.updatedAt) : row.faviconUrl || logoSrc;
  const faviconPreview = row.hasFavicon ? versioned("/api/site/favicon", row.updatedAt) : row.faviconUrl;
  const brand: SiteBrand = {
    title: row.title,
    description: row.description,
    logoSrc,
    footerText: row.footerText,
    footerLinks: row.footerLinks,
  };
  return {
    ...row,
    logoSrc,
    faviconHref,
    faviconPreview,
    themeForeground: row.themeColor ? themeForeground(row.themeColor) : null,
    brand,
  };
}

export const readSite = cache(async (): Promise<SiteView> => presentSite(await getSiteSettings()));
