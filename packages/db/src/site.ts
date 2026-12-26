import { eq, sql } from "drizzle-orm";
import { acceptSiteImage, DEFAULT_SITE_DESCRIPTION, DEFAULT_SITE_TITLE, parseFooterLinks, parsePublicHttpUrl, parseSiteDescription, parseSiteFooterText, parseSiteMaintenanceMessage, parseSiteTitle, parseThemeColor, readFooterLinks, type SiteBundle, type SiteBundleAsset, type SiteFooterLink } from "@check-cx/domain";
import { getDb, getSql } from "./client.ts";
import { bumpRevision } from "./revision.ts";
import { siteSettings } from "./schema.ts";
export type SiteAssetWrite = { mode: "keep" } | { mode: "clear" } | { mode: "url"; url: string } | { mode: "upload"; data: Uint8Array; mime: string };
export interface SiteSettingsWrite {
  title: string; description: string; footerText: string; footerLinks: SiteFooterLink[]; themeColor: string | null;
  maintenanceEnabled: boolean; maintenanceMessage: string; logo: SiteAssetWrite; favicon: SiteAssetWrite;
}
export interface SiteSettings extends Omit<SiteSettingsWrite, "logo" | "favicon"> {
  logoUrl: string | null; hasLogo: boolean; faviconUrl: string | null; hasFavicon: boolean; updatedAt: Date;
}
export interface SiteAsset { data: Buffer; mime: string; updatedAt: Date; }
function emptySite(): SiteSettings {
  return { title: DEFAULT_SITE_TITLE, description: DEFAULT_SITE_DESCRIPTION, logoUrl: null, hasLogo: false, faviconUrl: null, hasFavicon: false, footerText: "", footerLinks: [], themeColor: null, maintenanceEnabled: false, maintenanceMessage: "", updatedAt: new Date(0) };
}
function flag(value: unknown): boolean { return value === true || value === 1 || value === "t" || value === "true"; }
function asDate(value: Date | string): Date { return value instanceof Date ? value : new Date(value); }
function safeTheme(value: string | null): string | null { if (!value) return null; try { return parseThemeColor(value); } catch { return null; } }
export async function getSiteSettings(): Promise<SiteSettings> {
  const rows = await getDb().select({
    title: siteSettings.title, description: siteSettings.description, logoUrl: siteSettings.logoUrl, hasLogo: sql<boolean>`${siteSettings.logoData} is not null`,
    faviconUrl: siteSettings.faviconUrl, hasFavicon: sql<boolean>`${siteSettings.faviconData} is not null`, footerText: siteSettings.footerText,
    footerLinks: siteSettings.footerLinks, themeColor: siteSettings.themeColor, maintenanceEnabled: siteSettings.maintenanceEnabled,
    maintenanceMessage: siteSettings.maintenanceMessage, updatedAt: siteSettings.updatedAt,
  }).from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
  const row = rows[0];
  if (!row) return emptySite();
  const hasLogo = flag(row.hasLogo);
  const hasFavicon = flag(row.hasFavicon);
  return {
    title: row.title.trim() || DEFAULT_SITE_TITLE, description: row.description ?? "", logoUrl: hasLogo ? null : row.logoUrl, hasLogo,
    faviconUrl: hasFavicon ? null : row.faviconUrl, hasFavicon, footerText: row.footerText ?? "", footerLinks: readFooterLinks(row.footerLinks),
    themeColor: safeTheme(row.themeColor), maintenanceEnabled: flag(row.maintenanceEnabled), maintenanceMessage: row.maintenanceMessage ?? "", updatedAt: asDate(row.updatedAt),
  };
}
/** 用 hex 进出 bytea。postgres.js 在描述过 bytea 列之后，再绑定 Uint8Array 会把参数写成数组。 */
export async function readSiteAsset(kind: "logo" | "favicon"): Promise<SiteAsset | null> {
  const rows = await (kind === "logo"
    ? getSql()<{ data: string | null; mime: string | null; updated_at: Date | string }[]>`SELECT encode(logo_data, 'hex') AS data, logo_mime AS mime, updated_at FROM site_settings WHERE id = 1`
    : getSql()<{ data: string | null; mime: string | null; updated_at: Date | string }[]>`SELECT encode(favicon_data, 'hex') AS data, favicon_mime AS mime, updated_at FROM site_settings WHERE id = 1`);
  const row = rows[0];
  if (!row?.data || !row.mime) return null;
  return { data: Buffer.from(row.data, "hex"), mime: row.mime, updatedAt: asDate(row.updated_at) };
}
function bindAsset(asset: SiteAssetWrite, label: string) {
  if (asset.mode === "upload") return { mode: asset.mode, url: null, hex: Buffer.from(asset.data).toString("hex"), mime: acceptSiteImage(asset.data, asset.mime) };
  return { mode: asset.mode, url: asset.mode === "url" ? parsePublicHttpUrl(asset.url, label) : null, hex: "", mime: null };
}
export async function saveSiteSettings(next: SiteSettingsWrite): Promise<void> {
  const title = parseSiteTitle(next.title);
  const description = parseSiteDescription(next.description);
  const footerText = parseSiteFooterText(next.footerText);
  const footerLinks = parseFooterLinks(next.footerLinks);
  const themeColor = next.themeColor ? parseThemeColor(next.themeColor) : null;
  const maintenanceEnabled = next.maintenanceEnabled === true;
  const maintenanceMessage = parseSiteMaintenanceMessage(next.maintenanceMessage);
  const logo = bindAsset(next.logo, "Logo 链接");
  const favicon = bindAsset(next.favicon, "Favicon 链接");
  const links = JSON.stringify(footerLinks);
  await getSql()`
    INSERT INTO site_settings (id, title, description, logo_url, logo_data, logo_mime, favicon_url, favicon_data, favicon_mime, footer_text, footer_links, theme_color, maintenance_enabled, maintenance_message, updated_at)
    VALUES (1, ${title}, ${description}, ${logo.url}::text, CASE WHEN ${logo.mode} = 'upload' THEN decode(${logo.hex}, 'hex') ELSE NULL END, ${logo.mime}::text,
      ${favicon.url}::text, CASE WHEN ${favicon.mode} = 'upload' THEN decode(${favicon.hex}, 'hex') ELSE NULL END, ${favicon.mime}::text,
      ${footerText}, ${links}::jsonb, ${themeColor}::text, ${maintenanceEnabled}, ${maintenanceMessage}, now())
    ON CONFLICT (id) DO UPDATE SET
      title = EXCLUDED.title, description = EXCLUDED.description,
      logo_url = CASE WHEN ${logo.mode} = 'keep' THEN site_settings.logo_url ELSE EXCLUDED.logo_url END,
      logo_data = CASE WHEN ${logo.mode} = 'keep' THEN site_settings.logo_data WHEN ${logo.mode} = 'upload' THEN decode(${logo.hex}, 'hex') ELSE NULL END,
      logo_mime = CASE WHEN ${logo.mode} = 'keep' THEN site_settings.logo_mime ELSE EXCLUDED.logo_mime END,
      favicon_url = CASE WHEN ${favicon.mode} = 'keep' THEN site_settings.favicon_url ELSE EXCLUDED.favicon_url END,
      favicon_data = CASE WHEN ${favicon.mode} = 'keep' THEN site_settings.favicon_data WHEN ${favicon.mode} = 'upload' THEN decode(${favicon.hex}, 'hex') ELSE NULL END,
      favicon_mime = CASE WHEN ${favicon.mode} = 'keep' THEN site_settings.favicon_mime ELSE EXCLUDED.favicon_mime END,
      footer_text = EXCLUDED.footer_text, footer_links = EXCLUDED.footer_links, theme_color = EXCLUDED.theme_color,
      maintenance_enabled = EXCLUDED.maintenance_enabled, maintenance_message = EXCLUDED.maintenance_message, updated_at = now()
  `;
  await bumpRevision();
}
function siteAssetWrite(asset: SiteBundleAsset | null): SiteAssetWrite {
  if (!asset) return { mode: "clear" };
  if ("url" in asset) return { mode: "url", url: asset.url };
  return { mode: "upload", data: Uint8Array.from(Buffer.from(asset.dataBase64, "base64")), mime: asset.mime };
}
export async function importSiteBundle(site: SiteBundle): Promise<void> {
  await saveSiteSettings({
    title: site.title, description: site.description, footerText: site.footerText, footerLinks: site.footerLinks, themeColor: site.themeColor,
    maintenanceEnabled: site.maintenanceEnabled, maintenanceMessage: site.maintenanceMessage, logo: siteAssetWrite(site.logo), favicon: siteAssetWrite(site.favicon),
  });
}
