import assert from "node:assert/strict";
import test from "node:test";
import { applicationStatusLabel, parseApplicationStatus, probePassed } from "./application.ts";

test("申请状态只接受待审、已通过、已拒绝", () => {
  assert.equal(parseApplicationStatus("pending"), "pending");
  assert.equal(parseApplicationStatus("approved"), "approved");
  assert.equal(parseApplicationStatus("rejected"), "rejected");
  assert.throws(() => parseApplicationStatus("draft"), /申请状态无效/);
  assert.equal(applicationStatusLabel("pending"), "待审");
});

test("探测通过包含真实应答，失败和错误不能进入待审", () => {
  assert.equal(probePassed("operational"), true);
  assert.equal(probePassed("degraded"), true);
  assert.equal(probePassed("validation_failed"), true);
  assert.equal(probePassed("failed"), false);
  assert.equal(probePassed("error"), false);
});
