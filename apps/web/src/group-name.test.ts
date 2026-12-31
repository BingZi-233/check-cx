import assert from "node:assert/strict";
import test from "node:test";
import { decodeGroupName } from "../components/status/readout.ts";

test("decodeGroupName decodes percent-encoded path segments", () => {
  assert.equal(decodeGroupName("LLM%20Route"), "LLM Route");
  assert.equal(decodeGroupName("%E4%B8%AD%E6%96%87%2F%E5%88%86%E7%BB%84%20A"), "中文/分组 A");
  assert.equal(decodeGroupName("LLM Route"), "LLM Route");
  assert.equal(decodeGroupName("~%7Efoo"), "~~foo");
});

test("decodeGroupName keeps the raw value when encoding is malformed", () => {
  assert.doesNotThrow(() => decodeGroupName("%E0%A4%A"));
  assert.equal(decodeGroupName("%E0%A4%A"), "%E0%A4%A");
  assert.equal(decodeGroupName("bad%"), "bad%");
});
