export const DEFAULT_SITE_TITLE = "Check CX";
export const DEFAULT_SITE_DESCRIPTION = "AI 模型 API 健康监控";
export const DEFAULT_SITE_MAINTENANCE_MESSAGE = "网站正在维护，请稍后再来。";

export const SITE_TITLE_MAX = 80;
export const SITE_DESCRIPTION_MAX = 300;
export const SITE_FOOTER_TEXT_MAX = 400;
export const SITE_MAINTENANCE_MESSAGE_MAX = 500;
export const SITE_LINK_TEXT_MAX = 80;
export const SITE_URL_MAX = 2000;
export const SITE_FOOTER_LINKS_MAX = 12;
export const SITE_IMAGE_MAX_BYTES = 1024 * 1024;

export const SITE_IMAGE_MIMES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
  "image/x-icon",
  "image/vnd.microsoft.icon",
] as const;

export type SiteImageMime = (typeof SITE_IMAGE_MIMES)[number];

export interface SiteFooterLink {
  text: string;
  url: string;
  iconUrl: string | null;
}

const INK = "#15201b";
const PAPER = "#f2f4ef";

function chars(value: string): number {
  return [...value].length;
}

function canonicalMime(mime: string): string {
  const value = mime.split(";")[0]?.trim().toLowerCase() ?? "";
  if (value === "image/jpg" || value === "image/pjpeg") return "image/jpeg";
  return value;
}

export function isSiteImageMime(value: string): value is SiteImageMime {
  return (SITE_IMAGE_MIMES as readonly string[]).includes(canonicalMime(value));
}

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((byte, index) => bytes[index] === byte);
}

function isWebp(bytes: Uint8Array): boolean {
  return startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes.subarray(8), [0x57, 0x45, 0x42, 0x50]);
}

function isSvg(bytes: Uint8Array): boolean {
  const head = bytes.subarray(0, Math.min(bytes.length, 8192));
  if (head.includes(0)) return false;
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(head);
  } catch {
    return false;
  }
  let rest = text.replace(/^\uFEFF/, "").trimStart();
  rest = rest.replace(/^<\?xml\b[^?]*\?>\s*/i, "");
  rest = rest.replace(/^(?:<!--[\s\S]*?-->\s*)*/, "");
  return /^<svg(?:\s|>|\/)/i.test(rest);
}

/** 按文件头判断真实类型。对不上任何白名单时返回 null。 */
export function sniffSiteImage(bytes: Uint8Array): SiteImageMime | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (isWebp(bytes)) return "image/webp";
  if (startsWith(bytes, [0x00, 0x00, 0x01, 0x00])) return "image/x-icon";
  if (isSvg(bytes)) return "image/svg+xml";
  return null;
}

export function siteImageTypesMatch(stored: string, sniffed: SiteImageMime): boolean {
  const claimed = canonicalMime(stored);
  if (sniffed === "image/x-icon") {
    return claimed === "image/x-icon" || claimed === "image/vnd.microsoft.icon";
  }
  return claimed === sniffed;
}

/** 声明的 MIME 必须落在白名单里，并且和魔数一致。空类型或 octet-stream 时采用魔数结果。ICO 统一存成 image/x-icon。 */
export function acceptSiteImage(bytes: Uint8Array, declaredMime: string): SiteImageMime {
  if (bytes.byteLength === 0) throw new Error("图片是空的");
  if (bytes.byteLength > SITE_IMAGE_MAX_BYTES) throw new Error("图片不能超过 1MB");
  const sniffed = sniffSiteImage(bytes);
  if (!sniffed) throw new Error("只支持 PNG、JPEG、WebP、SVG 和 ICO");
  const declared = canonicalMime(declaredMime);
  if (!declared || declared === "application/octet-stream") return sniffed;
  if (!isSiteImageMime(declared)) throw new Error("图片类型不受支持");
  if (!siteImageTypesMatch(declared, sniffed)) throw new Error("图片内容和声明的类型不一致");
  return sniffed;
}

function siteText(input: string, label: string, max: number, required = false): string {
  const value = input.trim();
  if (required && !value) throw new Error(`${label}不能为空`);
  if (chars(value) > max) throw new Error(`${label}不能超过 ${max} 个字符`);
  return value;
}

export function parseSiteTitle(input: string): string {
  return siteText(input, "站点标题", SITE_TITLE_MAX, true);
}

export function parseSiteDescription(input: string): string {
  return siteText(input, "站点描述", SITE_DESCRIPTION_MAX);
}

export function parseSiteFooterText(input: string): string {
  return siteText(input, "页脚文字", SITE_FOOTER_TEXT_MAX);
}

export function parseSiteMaintenanceMessage(input: string): string {
  return siteText(input, "维护说明", SITE_MAINTENANCE_MESSAGE_MAX);
}

export function siteMaintenanceMessage(input: string): string {
  const value = input.trim();
  return value || DEFAULT_SITE_MAINTENANCE_MESSAGE;
}

export function parsePublicHttpUrl(input: string, label: string): string {
  const trimmed = siteText(input, label, SITE_URL_MAX, true);
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error(`${label}格式无效`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`${label}必须使用 http 或 https`);
  }
  if (!url.hostname) throw new Error(`${label}格式无效`);
  return url.href;
}

export function parseFooterLinks(
  pairs: Array<{ text: string; url: string; icon?: string; iconUrl?: string | null }>,
): SiteFooterLink[] {
  const links: SiteFooterLink[] = [];
  for (const pair of pairs) {
    const text = pair.text.trim();
    const url = pair.url.trim();
    const icon = (pair.icon ?? pair.iconUrl ?? "").trim();
    if (!text && !url && !icon) continue;
    if (!text || !url) throw new Error("页脚链接需要同时填写文字和地址");
    if (chars(text) > SITE_LINK_TEXT_MAX) throw new Error(`页脚链接文字不能超过 ${SITE_LINK_TEXT_MAX} 个字符`);
    links.push({
      text,
      url: parsePublicHttpUrl(url, "页脚链接"),
      iconUrl: icon ? parsePublicHttpUrl(icon, "页脚图标") : null,
    });
  }
  if (links.length > SITE_FOOTER_LINKS_MAX) throw new Error(`页脚链接不能超过 ${SITE_FOOTER_LINKS_MAX} 个`);
  return links;
}

/** 读出时丢掉不合法的项，避免一条坏数据把页面打垮。 */
export function readFooterLinks(value: unknown): SiteFooterLink[] {
  if (!Array.isArray(value)) return [];
  const links: SiteFooterLink[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as { text?: unknown; url?: unknown; iconUrl?: unknown };
    if (typeof record.text !== "string" || typeof record.url !== "string") continue;
    const text = record.text.trim();
    if (!text || chars(text) > SITE_LINK_TEXT_MAX) continue;
    let url: string;
    try {
      url = parsePublicHttpUrl(record.url, "页脚链接");
    } catch {
      continue;
    }
    let iconUrl: string | null = null;
    if (typeof record.iconUrl === "string" && record.iconUrl.trim()) {
      try {
        iconUrl = parsePublicHttpUrl(record.iconUrl, "页脚图标");
      } catch {
        iconUrl = null;
      }
    }
    links.push({ text, url, iconUrl });
    if (links.length === SITE_FOOTER_LINKS_MAX) break;
  }
  return links;
}

export function parseThemeColor(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const match = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(trimmed);
  if (!match) throw new Error("主题色必须是十六进制颜色，例如 #1f7a5a");
  const body = match[1] ?? "";
  const full = body.length === 3 ? [...body].map((char) => char + char).join("") : body;
  return `#${full.toLowerCase()}`;
}

function channel(hex: string, start: number): number {
  return Number.parseInt(hex.slice(start, start + 2), 16);
}

function linearize(value: number): number {
  const s = value / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const body = hex.slice(1);
  return (
    0.2126 * linearize(channel(body, 0)) +
    0.7152 * linearize(channel(body, 2)) +
    0.0722 * linearize(channel(body, 4))
  );
}

function contrast(a: number, b: number): number {
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

/** 在墨色和纸色里选对比度更高的一个，当作主色上的前景。 */
export function themeForeground(color: string): "#15201b" | "#f2f4ef" {
  const hex = parseThemeColor(color);
  if (!hex) throw new Error("主题色必须是十六进制颜色，例如 #1f7a5a");
  const base = luminance(hex);
  return contrast(base, luminance(INK)) >= contrast(base, luminance(PAPER)) ? INK : PAPER;
}
