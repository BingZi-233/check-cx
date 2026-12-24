import assert from "node:assert/strict";
import test from "node:test";
import type { Actor } from "@check-cx/domain";

test("saved model listings use only the authorized connection, new ones use form values", async (t) => {
  const saved = {
    type: "anthropic", apiStyle: "native", endpoint: "https://api.example.com/v1",
    requestQuery: null, apiKey: "saved-key", groupName: "one",
  };
  const findConnectionById = async (id: string) => id === "saved" ? saved : null;
  const listProviderModels = t.mock.fn(async (options: unknown) => options);
  t.mock.module("@check-cx/db", { namedExports: { findConnectionById } });
  t.mock.module("@check-cx/checker", { namedExports: { listProviderModels } });
  const { fetchModelList } = await import("./models.ts");
  const actor: Actor = { id: "1", role: "admin", email: "admin@example.com", groupName: null };
  const input = { type: "openai", apiStyle: "chat", baseURL: "https://other.example", requestQuery: "a=b", apiKey: "new-key" };
  for (const apiKey of ["", input.apiKey]) {
    await fetchModelList(actor, { ...input, connectionId: "saved", apiKey });
    assert.deepEqual(listProviderModels.mock.calls.at(-1)?.arguments[0], {
      type: saved.type, apiStyle: saved.apiStyle, baseURL: saved.endpoint, apiKey: saved.apiKey, requestQuery: null,
    });
  }
  await fetchModelList(actor, input);
  assert.deepEqual(listProviderModels.mock.calls.at(-1)?.arguments[0], input);
  await assert.rejects(fetchModelList(actor, { ...input, connectionId: "unknown" }), /无权/);
  await assert.rejects(fetchModelList({ ...actor, role: "guest" as Actor["role"] }, { connectionId: "saved" }), /无权/);
  assert.equal(listProviderModels.mock.callCount(), 3);
});
