import assert from "node:assert/strict";
import dns, { type LookupAddress, type LookupOptions } from "node:dns";
import test, { type TestContext } from "node:test";
import { listProviderModels } from "./models.ts";
import { measureEndpointPing } from "./ping.ts";
import { lookupPublicAddress } from "./provider-fetch.ts";

const publicAddresses = [
  { address: "1.1.1.1", family: 4 },
  { address: "2606:4700:4700::1111", family: 6 },
];

function mockLookup(t: TestContext, addresses: LookupAddress[]) {
  return t.mock.method(dns, "lookup", (host: string, options: LookupOptions, done: (error: null, result: LookupAddress[]) => void) => {
    assert.equal(host, "provider.example");
    assert.deepEqual(options, { all: true, family: 0 });
    queueMicrotask(() => done(null, addresses));
  });
}

function resolveForSocket(all: boolean) {
  return new Promise((resolve, reject) => {
    lookupPublicAddress("provider.example", { all }, (error, address, family) => {
      if (error) reject(error);
      else resolve(Array.isArray(address) ? address : { address, family });
    });
  });
}

test("socket lookup returns only the checked addresses and rechecks every request", async (t) => {
  const records = [...publicAddresses];
  const lookup = mockLookup(t, records);
  assert.deepEqual(await resolveForSocket(true), publicAddresses);
  assert.deepEqual(await resolveForSocket(false), publicAddresses[0]);
  records.push({ address: "::ffff:169.254.169.254", family: 6 });
  await assert.rejects(resolveForSocket(false), /内网/);
  records.length = 0;
  await assert.rejects(resolveForSocket(true), /解析结果无效/);
  assert.equal(lookup.mock.callCount(), 4);
});

test("model listing and ping reject mixed DNS answers before connecting", async (t) => {
  const lookup = mockLookup(t, [...publicAddresses, { address: "fd00::1", family: 6 }]);
  const baseURL = "https://provider.example/v1";
  await assert.rejects(listProviderModels({
    type: "openai", apiStyle: "chat", baseURL, apiKey: "test-key",
  }), /不能解析到本机、内网/);
  await assert.rejects(measureEndpointPing(baseURL), /不能解析到本机、内网/);
  assert.equal(lookup.mock.callCount(), 2);
});
