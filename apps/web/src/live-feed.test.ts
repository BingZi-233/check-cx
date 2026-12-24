import assert from "node:assert/strict";
import test from "node:test";
import { createLiveFeed } from "../lib/live-feed.ts";

test("SSE shares polls, broadcasts only changes and stops on abort or cancellation", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let revision = "one";
  const read = t.mock.fn(async () => revision);
  const feed = createLiveFeed(read);
  const client = new AbortController();
  const first = feed.subscribe(client.signal)!.getReader();
  const second = feed.subscribe(new AbortController().signal)!.getReader();
  await Promise.resolve();
  assert.equal(read.mock.callCount(), 1);
  for (const reader of [first, second]) {
    assert.equal(new TextDecoder().decode((await reader.read()).value), ": connected\n\n");
  }
  t.mock.timers.tick(3000);
  await Promise.resolve();
  revision = "two";
  t.mock.timers.tick(3000);
  for (const reader of [first, second]) {
    assert.equal(new TextDecoder().decode((await reader.read()).value), "data: two\n\n");
  }
  assert.equal(read.mock.callCount(), 3);
  client.abort();
  assert.ok((await first.read()).done);
  await second.cancel();
  t.mock.timers.tick(3000);
  assert.equal(read.mock.callCount(), 3);
});

test("SSE limits connections and frees slots immediately", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const feed = createLiveFeed(async () => "one");
  const connect = () => feed.subscribe(new AbortController().signal);
  const clients = Array.from({ length: 100 }, connect);
  assert.ok(clients.every(Boolean));
  assert.ok(feed.full);
  assert.equal(connect(), null);
  await clients.pop()!.cancel();
  assert.ok(connect());
});

test("an enqueue failure unsubscribes the last listener and stops polling", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let revision = 0;
  const read = t.mock.fn(async () => String(++revision));
  const feed = createLiveFeed(read);
  const reader = feed.subscribe(new AbortController().signal)!.getReader();
  await Promise.resolve();
  assert.equal(new TextDecoder().decode((await reader.read()).value), ": connected\n\n");
  t.mock.method(ReadableStreamDefaultController.prototype, "enqueue", () => { throw new Error("closed"); });
  t.mock.timers.tick(3000);
  await assert.rejects(reader.read(), /closed/);
  t.mock.timers.tick(3000);
  assert.equal(read.mock.callCount(), 2);
});
