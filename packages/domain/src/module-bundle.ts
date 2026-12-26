import {
  canonicalApiStyle, clampConcurrency, clampOfficialIntervalSeconds, clampPollIntervalSeconds, clampRetentionDays,
  isProviderType, normalizeBaseURL, normalizeRequestQuery, type ApiStyle, type ProviderType,
} from "./index.ts";
import { normalizeAnalyticsConfig } from "./analytics-sites.ts";
import {
  acceptSiteImage, parseFooterLinks, parsePublicHttpUrl, parseSiteDescription, parseSiteFooterText,
  parseSiteMaintenanceMessage, parseSiteTitle, parseThemeColor, type SiteFooterLink,
} from "./site.ts";

export const TRANSFER_MODULES = ["connections", "groups", "notifications", "users", "site", "settings", "visits"] as const;
export type TransferModule = (typeof TRANSFER_MODULES)[number];
export const IMPORT_MODULES = ["connections", "groups", "notifications", "users", "site", "settings"] as const;
export type ImportModule = (typeof IMPORT_MODULES)[number];

export interface ConnectionBundleModel { name: string; enabled: boolean; templateId?: string; templateName?: string; }
export interface ConnectionBundleItem {
  id?: string; type: ProviderType; apiStyle: ApiStyle; endpoint: string; requestQuery: string | null; apiKey: string;
  enabled: boolean; isMaintenance: boolean; groupName: string | null; subgroup: string | null; models: ConnectionBundleModel[];
}
export interface GroupBundleItem { id?: string; groupName: string; websiteUrl: string | null; tags: string; }
export interface NotificationBundleItem { id?: string; message: string; isActive: boolean; level: "info" | "warning" | "error"; }
export interface UserBundleItem { id?: string; email: string; isActive: boolean; }
export type SiteBundleAsset = { url: string } | { mime: string; dataBase64: string };
export interface SiteBundle {
  title: string; description: string; footerText: string; footerLinks: SiteFooterLink[]; themeColor: string | null;
  maintenanceEnabled: boolean; maintenanceMessage: string; logo: SiteBundleAsset | null; favicon: SiteBundleAsset | null;
}
export interface SettingsBundle {
  pollIntervalSeconds: number; concurrency: number; retentionDays: number; officialStatusIntervalSeconds: number;
  umamiUrl: string; umamiWebsiteId: string; umamiApiKey: string; umamiTrackerEnabled: boolean; umamiRecorderEnabled: boolean;
}
export type ParsedImportBundle =
  | { module: "connections"; connections: ConnectionBundleItem[] }
  | { module: "groups"; groups: GroupBundleItem[] }
  | { module: "notifications"; notifications: NotificationBundleItem[] }
  | { module: "users"; users: UserBundleItem[] }
  | { module: "site"; site: SiteBundle }
  | { module: "settings"; settings: SettingsBundle };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MODULE_LABEL: Record<TransferModule, string> = {
  connections: "连接", groups: "分组", notifications: "通知", users: "管理员", site: "网站", settings: "运行设置", visits: "访问",
};

export function isTransferModule(value: string): value is TransferModule {
  return (TRANSFER_MODULES as readonly string[]).includes(value);
}
export function isImportModule(value: string): value is ImportModule {
  return (IMPORT_MODULES as readonly string[]).includes(value);
}
export function transferModuleLabel(module: TransferModule): string { return MODULE_LABEL[module]; }
export function moduleBundleFilename(module: TransferModule, now = new Date()): string {
  return `check-cx-${module}-${now.toISOString().slice(0, 10)}.json`;
}

function invalid(module: TransferModule): never { throw new Error(`${MODULE_LABEL[module]}包格式无效`); }
function recordOf(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}
function text(value: unknown): string { return typeof value === "string" ? value.trim() : ""; }
function optionalId(value: unknown, module: TransferModule): string | undefined {
  if (value == null || value === "") return undefined;
  if (typeof value !== "string" || !UUID.test(value)) invalid(module);
  return value.toLowerCase();
}
function bool(value: unknown, module: TransferModule): boolean {
  if (typeof value !== "boolean") invalid(module);
  return value;
}
function take(seen: Set<string>, key: string, message: string) {
  if (seen.has(key)) throw new Error(message);
  seen.add(key);
}
function rootOf(payload: unknown, module: TransferModule): Record<string, unknown> {
  const root = recordOf(payload);
  if (!root || root.version !== 1 || root.module !== module) invalid(module);
  return root;
}
function decodeBase64(value: string): Uint8Array {
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch { throw new Error("网站包格式无效"); }
}
export function encodeBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function connectionModels(value: unknown): ConnectionBundleModel[] {
  if (!Array.isArray(value)) invalid("connections");
  const seen = new Set<string>();
  const models: ConnectionBundleModel[] = [];
  for (const item of value) {
    const record = recordOf(item);
    if (!record) invalid("connections");
    const name = text(record.name);
    if (!name) invalid("connections");
    if (seen.has(name)) throw new Error("连接包里有重复的模型");
    seen.add(name);
    const templateId = optionalId(record.templateId, "connections");
    const templateName = text(record.templateName).toLowerCase();
    models.push({ name, enabled: bool(record.enabled, "connections"), ...(templateId ? { templateId } : {}), ...(templateName ? { templateName } : {}) });
  }
  return models;
}

export function connectionsFromBundle(payload: unknown): ConnectionBundleItem[] {
  const root = rootOf(payload, "connections");
  if (!Array.isArray(root.connections)) invalid("connections");
  if (root.connections.length === 0) throw new Error("文件里没有连接");
  const seen = new Set<string>();
  const result: ConnectionBundleItem[] = [];
  for (const item of root.connections) {
    const record = recordOf(item);
    if (!record) invalid("connections");
    const type = text(record.type);
    if (!isProviderType(type)) invalid("connections");
    const apiStyle = canonicalApiStyle(type, text(record.apiStyle));
    if (!apiStyle) invalid("connections");
    let endpoint: string;
    let requestQuery: string | null;
    try {
      endpoint = normalizeBaseURL(type, text(record.endpoint), apiStyle);
      requestQuery = record.requestQuery == null || record.requestQuery === "" ? null : normalizeRequestQuery(String(record.requestQuery));
    } catch { invalid("connections"); }
    if (typeof record.apiKey !== "string") invalid("connections");
    const apiKey = record.apiKey.trim();
    const id = optionalId(record.id, "connections");
    if (id) take(seen, `id\0${id}`, "连接包里有重复的连接");
    if (apiKey) take(seen, `key\0${type}\0${endpoint}\0${apiKey}`, "连接包里有重复的连接");
    result.push({
      ...(id ? { id } : {}), type, apiStyle, endpoint, requestQuery, apiKey,
      enabled: bool(record.enabled, "connections"), isMaintenance: bool(record.isMaintenance, "connections"),
      groupName: text(record.groupName) || null, subgroup: text(record.subgroup) || null, models: connectionModels(record.models ?? []),
    });
  }
  return result;
}

export function groupsFromBundle(payload: unknown): GroupBundleItem[] {
  const root = rootOf(payload, "groups");
  if (!Array.isArray(root.groups)) invalid("groups");
  if (root.groups.length === 0) throw new Error("文件里没有分组");
  const seen = new Set<string>();
  const result: GroupBundleItem[] = [];
  for (const item of root.groups) {
    const record = recordOf(item);
    if (!record) invalid("groups");
    const groupName = text(record.groupName);
    if (!groupName) throw new Error("分组名不能为空");
    const id = optionalId(record.id, "groups");
    if (id) take(seen, `id\0${id}`, "分组包里有重复的分组");
    take(seen, `name\0${groupName}`, "分组包里有重复的分组");
    const website = text(record.websiteUrl);
    if (typeof record.tags !== "string") invalid("groups");
    result.push({ ...(id ? { id } : {}), groupName, websiteUrl: website ? parsePublicHttpUrl(website, "分组网站") : null, tags: record.tags });
  }
  return result;
}

export function notificationsFromBundle(payload: unknown): NotificationBundleItem[] {
  const root = rootOf(payload, "notifications");
  if (!Array.isArray(root.notifications)) invalid("notifications");
  if (root.notifications.length === 0) throw new Error("文件里没有通知");
  const seen = new Set<string>();
  const result: NotificationBundleItem[] = [];
  for (const item of root.notifications) {
    const record = recordOf(item);
    if (!record) invalid("notifications");
    const message = text(record.message);
    if (!message) throw new Error("通知内容不能为空");
    const level = text(record.level);
    if (level !== "info" && level !== "warning" && level !== "error") invalid("notifications");
    const id = optionalId(record.id, "notifications");
    if (id) take(seen, `id\0${id}`, "通知包里有重复的通知");
    result.push({ ...(id ? { id } : {}), message, isActive: bool(record.isActive, "notifications"), level });
  }
  return result;
}

export function usersFromBundle(payload: unknown): UserBundleItem[] {
  const root = rootOf(payload, "users");
  if (!Array.isArray(root.users)) invalid("users");
  if (root.users.length === 0) throw new Error("文件里没有管理员");
  const seen = new Set<string>();
  const result: UserBundleItem[] = [];
  for (const item of root.users) {
    const record = recordOf(item);
    if (!record) invalid("users");
    const email = text(record.email).toLowerCase();
    if (!email || !email.includes("@")) throw new Error("管理员邮箱无效");
    const id = optionalId(record.id, "users");
    if (id) take(seen, `id\0${id}`, "管理员包里有重复的管理员");
    take(seen, `email\0${email}`, "管理员包里有重复的管理员");
    result.push({ ...(id ? { id } : {}), email, isActive: bool(record.isActive, "users") });
  }
  return result;
}

function siteAsset(value: unknown): SiteBundleAsset | null {
  if (value == null) return null;
  const record = recordOf(value);
  if (!record) invalid("site");
  if (typeof record.url === "string") return { url: parsePublicHttpUrl(record.url, "图片链接") };
  if (typeof record.mime !== "string" || typeof record.dataBase64 !== "string" || !record.dataBase64) invalid("site");
  const bytes = decodeBase64(record.dataBase64);
  return { mime: acceptSiteImage(bytes, record.mime), dataBase64: encodeBase64(bytes) };
}

export function siteFromBundle(payload: unknown): SiteBundle {
  const root = rootOf(payload, "site");
  const record = recordOf(root.site);
  if (!record) invalid("site");
  if (!Array.isArray(record.footerLinks)) invalid("site");
  return {
    title: parseSiteTitle(text(record.title)),
    description: parseSiteDescription(typeof record.description === "string" ? record.description : invalid("site")),
    footerText: parseSiteFooterText(typeof record.footerText === "string" ? record.footerText : invalid("site")),
    footerLinks: parseFooterLinks(record.footerLinks.map((item) => {
      const link = recordOf(item);
      if (!link) invalid("site");
      return { text: typeof link.text === "string" ? link.text : "", url: typeof link.url === "string" ? link.url : "", iconUrl: typeof link.iconUrl === "string" ? link.iconUrl : null };
    })),
    themeColor: record.themeColor == null || record.themeColor === "" ? null : parseThemeColor(String(record.themeColor)),
    maintenanceEnabled: bool(record.maintenanceEnabled, "site"),
    maintenanceMessage: parseSiteMaintenanceMessage(typeof record.maintenanceMessage === "string" ? record.maintenanceMessage : invalid("site")),
    logo: siteAsset(record.logo ?? null),
    favicon: siteAsset(record.favicon ?? null),
  };
}

export function settingsFromBundle(payload: unknown): SettingsBundle {
  const root = rootOf(payload, "settings");
  const record = recordOf(root.settings);
  if (!record) invalid("settings");
  const analytics = normalizeAnalyticsConfig({
    url: typeof record.umamiUrl === "string" ? record.umamiUrl : invalid("settings"),
    websiteId: typeof record.umamiWebsiteId === "string" ? record.umamiWebsiteId : invalid("settings"),
    apiKey: typeof record.umamiApiKey === "string" ? record.umamiApiKey : invalid("settings"),
    trackerEnabled: bool(record.umamiTrackerEnabled, "settings"),
    recorderEnabled: bool(record.umamiRecorderEnabled, "settings"),
  });
  return {
    pollIntervalSeconds: clampPollIntervalSeconds(Number(record.pollIntervalSeconds)),
    concurrency: clampConcurrency(Number(record.concurrency)),
    retentionDays: clampRetentionDays(Number(record.retentionDays)),
    officialStatusIntervalSeconds: clampOfficialIntervalSeconds(Number(record.officialStatusIntervalSeconds)),
    umamiUrl: analytics.url, umamiWebsiteId: analytics.websiteId, umamiApiKey: analytics.apiKey,
    umamiTrackerEnabled: analytics.trackerEnabled, umamiRecorderEnabled: analytics.recorderEnabled,
  };
}

export function parseImportBundle(payload: unknown, module: ImportModule): ParsedImportBundle {
  if (module === "connections") return { module, connections: connectionsFromBundle(payload) };
  if (module === "groups") return { module, groups: groupsFromBundle(payload) };
  if (module === "notifications") return { module, notifications: notificationsFromBundle(payload) };
  if (module === "users") return { module, users: usersFromBundle(payload) };
  if (module === "site") return { module, site: siteFromBundle(payload) };
  return { module, settings: settingsFromBundle(payload) };
}

export function connectionBundle(connections: ConnectionBundleItem[]) {
  return {
    version: 1 as const, module: "connections" as const,
    connections: connections.map((item) => ({
      ...(item.id ? { id: item.id } : {}), type: item.type, apiStyle: item.apiStyle, endpoint: item.endpoint, requestQuery: item.requestQuery,
      apiKey: item.apiKey, enabled: item.enabled, isMaintenance: item.isMaintenance, groupName: item.groupName, subgroup: item.subgroup,
      models: item.models.map((model) => ({
        name: model.name, enabled: model.enabled, ...(model.templateId ? { templateId: model.templateId } : {}), ...(model.templateName ? { templateName: model.templateName } : {}),
      })),
    })),
  };
}
export function groupBundle(groups: GroupBundleItem[]) {
  return { version: 1 as const, module: "groups" as const, groups: groups.map((item) => ({ ...(item.id ? { id: item.id } : {}), groupName: item.groupName, websiteUrl: item.websiteUrl, tags: item.tags })) };
}
export function notificationBundle(notifications: NotificationBundleItem[]) {
  return { version: 1 as const, module: "notifications" as const, notifications: notifications.map((item) => ({ ...(item.id ? { id: item.id } : {}), message: item.message, isActive: item.isActive, level: item.level })) };
}
export function userBundle(users: UserBundleItem[]) {
  return { version: 1 as const, module: "users" as const, users: users.map((item) => ({ ...(item.id ? { id: item.id } : {}), email: item.email, isActive: item.isActive })) };
}
export function siteBundle(site: SiteBundle) {
  return { version: 1 as const, module: "site" as const, site };
}
export function settingsBundle(settings: SettingsBundle) {
  return { version: 1 as const, module: "settings" as const, settings };
}
export function visitsBundle(report: unknown) {
  return { version: 1 as const, module: "visits" as const, report };
}
