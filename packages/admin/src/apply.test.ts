import assert from "node:assert/strict";
import test from "node:test";

test("探测失败不写入申请，探测通过才进入待审", async (t) => {
  const saved: Array<{ probeStatus?: string; apiKey?: string }> = [];
  let probe = { status: "failed", message: "请求失败" };
  t.mock.module("@check-cx/checker", {
    namedExports: {
      listProviderModels: async () => ["demo"],
      runCheck: async () => probe,
    },
  });
  t.mock.module("@check-cx/db", {
    namedExports: {
      findApplicationByUserId: async () => null,
      savePendingApplication: async (input: { probeStatus?: string; apiKey?: string }) => { saved.push(input); },
      approveApplication: async () => {},
      rejectApplication: async () => {},
    },
  });
  const { submitListingApplication } = await import("./apply.ts");
  const form = new FormData();
  form.set("groupName", "Demo");
  form.set("websiteUrl", "https://example.com");
  form.set("type", "openai");
  form.set("apiStyle", "openai-completions");
  form.set("endpoint", "https://api.example.com/v1");
  form.set("apiKey", "sk-test");
  form.set("model", "demo");
  const applicant = { id: "user-1", email: "a@example.com", name: "A", image: null };
  await assert.rejects(submitListingApplication(applicant, form), /请求失败/);
  assert.deepEqual(saved, []);
  probe = { status: "operational", message: "应答正常" };
  await submitListingApplication(applicant, form);
  assert.equal(saved.length, 1);
  assert.equal(saved[0]?.probeStatus, "operational");
  assert.equal(saved[0]?.apiKey, "sk-test");
});
