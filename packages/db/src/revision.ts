import { eq } from "drizzle-orm";
import { getDb, type Transaction } from "./client.ts";
import { dataRevision } from "./schema.ts";

export async function readRevision(): Promise<string> {
  const rows = await getDb().select().from(dataRevision).where(eq(dataRevision.id, 1)).limit(1);
  return rows[0]?.bumpedAt.toISOString() ?? new Date(0).toISOString();
}

export async function bumpRevision(tx?: Transaction): Promise<void> {
  await (tx ?? getDb())
    .insert(dataRevision)
    .values({ id: 1, bumpedAt: new Date() })
    .onConflictDoUpdate({ target: dataRevision.id, set: { bumpedAt: new Date() } });
}
