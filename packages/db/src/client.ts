import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.ts";
type Sql = ReturnType<typeof postgres>;
type Database = ReturnType<typeof drizzle<typeof schema>>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
const globalStore = globalThis as { __checkCxSql?: Sql; __checkCxDb?: Database };
export function getSql(): Sql {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("缺少 DATABASE_URL");
  }
  if (!globalStore.__checkCxSql) {
    globalStore.__checkCxSql = postgres(url, { max: 10, onnotice: () => {} });
  }
  return globalStore.__checkCxSql;
}
export function getDb(): Database {
  if (!globalStore.__checkCxDb) {
    globalStore.__checkCxDb = drizzle(getSql(), { schema });
  }
  return globalStore.__checkCxDb;
}
