import assert from "node:assert/strict";
import test from "node:test";
import * as db from "@check-cx/db";

test("saving a group rejects unsafe links and normalizes valid websites", async (t) => {
  const upsertGroup = t.mock.fn(async (input: { websiteUrl: string | null }) => input);
  t.mock.module("@check-cx/db", { namedExports: { ...db, upsertGroup } });
  const { handleAdminAction } = await import("./actions.ts");
  const actor = { id: "1", role: "admin" as const, email: "admin@example.com", groupName: null };
  const form = new FormData();
  form.set("op", "save-group");
  form.set("websiteUrl", "javascript:alert(1)");
  await assert.rejects(handleAdminAction(actor, form), /分组网站必须使用 http 或 https/);
  assert.equal(upsertGroup.mock.callCount(), 0);
  form.set("websiteUrl", "https://example.com");
  await handleAdminAction(actor, form);
  assert.equal(upsertGroup.mock.calls[0].arguments[0].websiteUrl, "https://example.com/");
});
