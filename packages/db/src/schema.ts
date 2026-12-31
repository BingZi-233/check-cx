import { bigint, boolean, customType, doublePrecision, integer, jsonb, pgTable, smallint, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import type { AvailabilityStat, ProviderStatistics, SiteFooterLink, TimelinePoint } from "@check-cx/domain";
const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType() { return "bytea"; },
  toDriver(value) { return Buffer.isBuffer(value) ? value : Buffer.from(value); },
  fromDriver(value) { return Buffer.isBuffer(value) ? value : Buffer.from(value); },
});
const ts = (name: string) => timestamp(name, { withTimezone: true });
const stamps = { createdAt: ts("created_at").notNull().defaultNow(), updatedAt: ts("updated_at").notNull().defaultNow() };
export const checkRequestTemplates = pgTable("check_request_templates", {
  id: uuid("id").primaryKey().defaultRandom(), name: text("name").notNull(), type: text("type").notNull(),
  requestHeader: jsonb("request_header").$type<Record<string, string> | null>(), metadata: jsonb("metadata").$type<Record<string, unknown> | null>(), ...stamps,
});
export const checkModels = pgTable("check_models", {
  id: uuid("id").primaryKey().defaultRandom(), type: text("type").notNull(), model: text("model").notNull(), ...stamps,
}, (table) => [unique("check_models_type_model_key").on(table.type, table.model)]);
export const checkConnections = pgTable("check_connections", {
  id: uuid("id").primaryKey().defaultRandom(), type: text("type").notNull(), apiStyle: text("api_style").notNull(), endpoint: text("endpoint").notNull(),
  requestQuery: text("request_query"), apiKey: text("api_key").notNull(), enabled: boolean("enabled").notNull().default(true),
  isMaintenance: boolean("is_maintenance").notNull().default(false), groupName: text("group_name"), subgroup: text("subgroup"), ...stamps,
});
export const checkConfigs = pgTable("check_configs", {
  id: uuid("id").primaryKey().defaultRandom(), connectionId: uuid("connection_id").notNull(), modelId: uuid("model_id").notNull(),
  templateId: uuid("template_id"), enabled: boolean("enabled").notNull().default(true), ...stamps,
}, (table) => [unique("check_configs_connection_model_key").on(table.connectionId, table.modelId)]);
export const checkHistory = pgTable("check_history", {
  id: bigint("id", { mode: "number" }).generatedByDefaultAsIdentity(), configId: uuid("config_id").notNull(), status: text("status").notNull(),
  latencyMs: integer("latency_ms"), pingLatencyMs: doublePrecision("ping_latency_ms"), checkedAt: ts("checked_at").notNull(), message: text("message"),
});
export const checkChallenges = pgTable("check_challenges", {
  id: bigint("id", { mode: "number" }).generatedByDefaultAsIdentity(), configId: uuid("config_id").notNull(), category: text("category").notNull(),
  expectedAnswer: text("expected_answer").notNull(), responseExcerpt: text("response_excerpt"), passed: boolean("passed").notNull(),
  latencyMs: integer("latency_ms"), checkedAt: ts("checked_at").notNull(),
});
export const groupInfo = pgTable("group_info", {
  id: uuid("id").primaryKey().defaultRandom(), groupName: text("group_name").notNull(), websiteUrl: text("website_url"), tags: text("tags").notNull().default(""), ...stamps,
});
export const systemNotifications = pgTable("system_notifications", {
  id: uuid("id").primaryKey().defaultRandom(), message: text("message").notNull(), isActive: boolean("is_active").notNull().default(true),
  level: text("level").notNull().default("info"), createdAt: ts("created_at").notNull().defaultNow(),
});
export const adminUsers = pgTable("admin_users", {
  id: uuid("id").primaryKey().defaultRandom(), email: text("email").notNull(), role: text("role").notNull(), groupName: text("group_name"),
  authUserId: text("auth_user_id"), isActive: boolean("is_active").notNull().default(true), invitedAt: ts("invited_at").notNull().defaultNow(),
  activatedAt: ts("activated_at"), ...stamps,
});
export const runtimeSettings = pgTable("runtime_settings", {
  id: smallint("id").primaryKey(), pollIntervalSeconds: integer("poll_interval_seconds").notNull(), concurrency: integer("concurrency").notNull(),
  retentionDays: integer("retention_days").notNull(), officialStatusIntervalSeconds: integer("official_status_interval_seconds").notNull(),
  umamiUrl: text("umami_url").notNull().default(""), umamiWebsiteId: text("umami_website_id").notNull().default(""), umamiApiKey: text("umami_api_key").notNull().default(""),
  umamiTrackerEnabled: boolean("umami_tracker_enabled").notNull().default(true), umamiRecorderEnabled: boolean("umami_recorder_enabled").notNull().default(false),
  umamiSeeded: boolean("umami_seeded").notNull().default(false), updatedAt: ts("updated_at").notNull().defaultNow(),
});
export const siteSettings = pgTable("site_settings", {
  id: smallint("id").primaryKey(), title: text("title").notNull(), description: text("description").notNull(),
  logoUrl: text("logo_url"), logoData: bytea("logo_data"), logoMime: text("logo_mime"),
  faviconUrl: text("favicon_url"), faviconData: bytea("favicon_data"), faviconMime: text("favicon_mime"),
  footerText: text("footer_text").notNull(), footerLinks: jsonb("footer_links").$type<SiteFooterLink[]>().notNull(), themeColor: text("theme_color"),
  maintenanceEnabled: boolean("maintenance_enabled").notNull().default(false), maintenanceMessage: text("maintenance_message").notNull().default(""),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});
export const dataRevision = pgTable("data_revision", { id: smallint("id").primaryKey(), bumpedAt: ts("bumped_at").notNull().defaultNow() });
export const officialStatus = pgTable("official_status", {
  provider: text("provider").primaryKey(), status: text("status").notNull(), message: text("message").notNull(), checkedAt: ts("checked_at").notNull(),
});
export const checkSnapshots = pgTable("check_snapshots", {
  configId: uuid("config_id").primaryKey(), name: text("name").notNull(), type: text("type").notNull(), model: text("model").notNull(),
  groupName: text("group_name"), subgroup: text("subgroup"), endpoint: text("endpoint").notNull(), enabled: boolean("enabled").notNull(),
  isMaintenance: boolean("is_maintenance").notNull(), latest: jsonb("latest").$type<TimelinePoint | null>(), timeline: jsonb("timeline").$type<TimelinePoint[]>().notNull(),
  statistics: jsonb("statistics").$type<ProviderStatistics>().notNull(), availability: jsonb("availability").$type<AvailabilityStat[]>().notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});
export const authUser = pgTable("user", {
  id: text("id").primaryKey(), name: text("name").notNull(), email: text("email").notNull(), emailVerified: boolean("email_verified").notNull(),
  image: text("image"), createdAt: ts("created_at").notNull(), updatedAt: ts("updated_at").notNull(),
});
export const authSession = pgTable("session", {
  id: text("id").primaryKey(), expiresAt: ts("expires_at").notNull(), token: text("token").notNull(), createdAt: ts("created_at").notNull(),
  updatedAt: ts("updated_at").notNull(), ipAddress: text("ip_address"), userAgent: text("user_agent"), userId: text("user_id").notNull(),
});
export const authAccount = pgTable("account", {
  id: text("id").primaryKey(), accountId: text("account_id").notNull(), providerId: text("provider_id").notNull(), userId: text("user_id").notNull(),
  accessToken: text("access_token"), refreshToken: text("refresh_token"), idToken: text("id_token"), accessTokenExpiresAt: ts("access_token_expires_at"),
  refreshTokenExpiresAt: ts("refresh_token_expires_at"), scope: text("scope"), password: text("password"), createdAt: ts("created_at").notNull(), updatedAt: ts("updated_at").notNull(),
});
export const authVerification = pgTable("verification", {
  id: text("id").primaryKey(), identifier: text("identifier").notNull(), value: text("value").notNull(), expiresAt: ts("expires_at").notNull(),
  createdAt: ts("created_at"), updatedAt: ts("updated_at"),
});
export const listingApplications = pgTable("listing_applications", {
  id: uuid("id").primaryKey().defaultRandom(), authUserId: text("auth_user_id").notNull(), githubEmail: text("github_email").notNull(),
  githubName: text("github_name").notNull(), githubImage: text("github_image"), status: text("status").notNull(), groupName: text("group_name").notNull(),
  subgroup: text("subgroup"), websiteUrl: text("website_url"), type: text("type").notNull(), apiStyle: text("api_style").notNull(), endpoint: text("endpoint").notNull(),
  requestQuery: text("request_query"), apiKey: text("api_key").notNull(), model: text("model").notNull(), probeStatus: text("probe_status"),
  probeMessage: text("probe_message"), probedAt: ts("probed_at"), connectionId: uuid("connection_id"), reviewedAt: ts("reviewed_at"), ...stamps,
}, (table) => [unique("listing_applications_auth_user_id_key").on(table.authUserId)]);
