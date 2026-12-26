import assert from "node:assert/strict";
import test from "node:test";
import * as db from "@check-cx/db";

test("module import requires an admin and writes a parsed group bundle", async (t) => {
  const importGroupBundle = t.mock.fn(async () => {});
  t.mock.module("@check-cx/db", { namedExports: { ...db, importGroupBundle } });
  const { handleAdminAction } = await import("./actions.ts");
  const admin = { id: "1", role: "admin" as const, email: "admin@example.com", groupName: null };
  const member = { id: "2", role: "member" as never, email: "member@example.com", groupName: null };
  const payload = { version: 1, module: "groups", groups: [{ groupName: "Packy", websiteUrl: null, tags: "" }] };
  const form = new FormData();
  form.set("op", "import-module");
  form.set("module", "groups");
  form.set("file", new File([JSON.stringify(payload)], "groups.json", { type: "application/json" }));
  await assert.rejects(handleAdminAction(member, form), /需要管理员权限/);
  assert.equal(importGroupBundle.mock.callCount(), 0);
  await handleAdminAction(admin, form);
  assert.equal(importGroupBundle.mock.callCount(), 1);
  assert.equal(importGroupBundle.mock.calls[0]?.arguments[0]?.[0]?.groupName, "Packy");
});
