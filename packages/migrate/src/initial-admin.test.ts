import assert from "node:assert/strict";
import test from "node:test";
import { parseInitialAdminEmail } from "./initial-admin.ts";

test("空的初始管理员邮箱不写入邀请", () => {
  assert.equal(parseInitialAdminEmail(undefined), null);
  assert.equal(parseInitialAdminEmail(""), null);
  assert.equal(parseInitialAdminEmail("   "), null);
});

test("初始管理员邮箱会去掉空白并转成小写", () => {
  assert.equal(parseInitialAdminEmail(" Admin@Example.com "), "admin@example.com");
});

test("无效的初始管理员邮箱会失败", () => {
  assert.throws(() => parseInitialAdminEmail("not-an-email"), /INITIAL_ADMIN_EMAIL/);
  assert.throws(() => parseInitialAdminEmail(`${"a".repeat(320)}@example.com`), /INITIAL_ADMIN_EMAIL/);
});
