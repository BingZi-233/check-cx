import assert from "node:assert/strict";
import test from "node:test";
import { drizzle } from "drizzle-orm/pg-proxy";

test("delete and disable lock enabled admins and protect the last one", async (t) => {
  const user = { id: "admin-1", email: "admin@example.com", role: "admin" as const, isActive: false, groupName: null };
  let active = [user.id];
  const writes: string[] = [];
  const tx = drizzle(async (sql, params) => {
    if (sql.startsWith("select")) {
      assert.match(sql, /order by .* for update$/);
      assert.deepEqual(params.slice(1), ["admin", true]);
      return { rows: active.map((id) => [id === params[0]]) };
    }
    writes.push(sql.split(" ")[0]);
    return { rows: [] };
  });
  const getDb = () => ({ transaction: (run: (db: typeof tx) => Promise<void>) => run(tx) });
  t.mock.module("./client.ts", { namedExports: { getDb } });
  t.mock.module("./revision.ts", { namedExports: { bumpRevision: async () => {} } });
  const { deleteAdminUser, upsertAdminUser } = await import("./writes.ts");
  await assert.rejects(deleteAdminUser(user.id), /最后一名/);
  await assert.rejects(upsertAdminUser(user), /最后一名/);
  assert.deepEqual(writes, []);
  await deleteAdminUser("disabled");
  active = [user.id, "admin-2"];
  await upsertAdminUser(user);
  assert.deepEqual(writes, ["delete", "update"]);
});
