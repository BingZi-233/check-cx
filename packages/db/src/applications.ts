import { desc, eq } from "drizzle-orm";
import { parseApplicationStatus, type ApplicationStatus, type ApiStyle, type ProviderType } from "@check-cx/domain";
import { getDb } from "./client.ts";
import { listingApplications } from "./schema.ts";
import { listConnections, listGroups } from "./catalog.ts";
import { upsertConnection, upsertGroup } from "./writes.ts";

export interface ListingApplicationWrite {
  authUserId: string;
  githubEmail: string;
  githubName: string;
  githubImage: string | null;
  groupName: string;
  subgroup: string | null;
  websiteUrl: string | null;
  type: ProviderType;
  apiStyle: ApiStyle;
  endpoint: string;
  requestQuery: string | null;
  apiKey: string;
  model: string;
  probeStatus: string;
  probeMessage: string;
}

function asApplication(row: typeof listingApplications.$inferSelect) {
  return { ...row, status: parseApplicationStatus(row.status) };
}

export async function findApplicationByUserId(authUserId: string) {
  const rows = await getDb().select().from(listingApplications).where(eq(listingApplications.authUserId, authUserId)).limit(1);
  return rows[0] ? asApplication(rows[0]) : null;
}

export async function findApplicationById(id: string) {
  const rows = await getDb().select().from(listingApplications).where(eq(listingApplications.id, id)).limit(1);
  return rows[0] ? asApplication(rows[0]) : null;
}

export async function listApplications() {
  const rows = await getDb().select().from(listingApplications).orderBy(desc(listingApplications.updatedAt));
  return rows.map(asApplication).sort((left, right) => Number(left.status !== "pending") - Number(right.status !== "pending"));
}

export async function savePendingApplication(input: ListingApplicationWrite): Promise<void> {
  const now = new Date();
  const current = await findApplicationByUserId(input.authUserId);
  const values = {
    githubEmail: input.githubEmail, githubName: input.githubName, githubImage: input.githubImage, status: "pending" satisfies ApplicationStatus,
    groupName: input.groupName, subgroup: input.subgroup, websiteUrl: input.websiteUrl, type: input.type, apiStyle: input.apiStyle, endpoint: input.endpoint,
    requestQuery: input.requestQuery, apiKey: input.apiKey, model: input.model, probeStatus: input.probeStatus, probeMessage: input.probeMessage,
    probedAt: now, reviewedAt: null, updatedAt: now,
  };
  if (current) await getDb().update(listingApplications).set(values).where(eq(listingApplications.id, current.id));
  else await getDb().insert(listingApplications).values({ ...values, authUserId: input.authUserId, createdAt: now });
}

async function groupTaken(groupName: string, connectionId: string | null): Promise<boolean> {
  const [groups, connections] = await Promise.all([listGroups(), listConnections()]);
  const owned = connectionId ? connections.find((row) => row.id === connectionId) : null;
  if (owned && (owned.groupName?.trim() || "") === groupName) return false;
  return groups.some((row) => row.groupName === groupName) || connections.some((row) => (row.groupName?.trim() || "") === groupName);
}

export async function approveApplication(id: string): Promise<void> {
  const application = await findApplicationById(id);
  if (!application) throw new Error("申请不存在");
  if (application.status !== "pending") throw new Error("只能审核待审申请");
  if (await groupTaken(application.groupName, application.connectionId)) throw new Error("这个名称已经在面板上");
  const groups = await listGroups();
  const existingGroup = groups.find((row) => row.groupName === application.groupName);
  await upsertGroup({ id: existingGroup?.id, groupName: application.groupName, websiteUrl: application.websiteUrl, tags: existingGroup?.tags ?? "" });
  const connectionId = await upsertConnection({
    id: application.connectionId ?? undefined, type: application.type as ProviderType, apiStyle: application.apiStyle, endpoint: application.endpoint,
    requestQuery: application.requestQuery, apiKey: application.apiKey, enabled: true, isMaintenance: false, groupName: application.groupName,
    subgroup: application.subgroup ?? null, models: [{ name: application.model, enabled: true, templateId: null }],
  });
  await getDb().update(listingApplications).set({ connectionId, updatedAt: new Date() }).where(eq(listingApplications.id, id));
  await getDb().update(listingApplications).set({ status: "approved", reviewedAt: new Date(), updatedAt: new Date() }).where(eq(listingApplications.id, id));
}

export async function rejectApplication(id: string): Promise<void> {
  const application = await findApplicationById(id);
  if (!application) throw new Error("申请不存在");
  if (application.status !== "pending") throw new Error("只能审核待审申请");
  await getDb().update(listingApplications).set({ status: "rejected", reviewedAt: new Date(), updatedAt: new Date() }).where(eq(listingApplications.id, id));
}
