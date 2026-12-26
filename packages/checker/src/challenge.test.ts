import assert from "node:assert/strict";
import test from "node:test";
import { generateChallenge, probeLibraryCounts, validateResponse } from "./challenge.ts";
const BANNED = [
  "Reply with ONLY that one word",
  "Don't use any tools",
  "Answer with that single word",
  "nothing else",
  "No tool calls",
  "just the one word",
  "Category:",
  "Options:",
  "Passage:",
];
test("the probe library stays large", () => {
  const counts = probeLibraryCounts();
  assert.ok(counts.facts >= 24);
  assert.ok(counts.arithmeticFrames >= 6);
  assert.ok(counts.calendarFrames >= 6);
  assert.equal(counts.days, 7);
  assert.ok(counts.numberWords >= 21);
});
test("probes stay English, hide the answer, and still grade the word", () => {
  const prompts = new Set<string>();
  const categories = new Set<string>();
  for (let index = 0; index < 80; index += 1) {
    const challenge = generateChallenge();
    prompts.add(challenge.prompt);
    categories.add(challenge.category);
    assert.match(challenge.expectedAnswer, /^[a-z0-9]+$/);
    assert.equal(challenge.prompt.toLowerCase().split(/[^a-z0-9]+/).includes(challenge.expectedAnswer), false);
    assert.equal(validateResponse(challenge.expectedAnswer, challenge.expectedAnswer, challenge.prompt).valid, true);
    assert.equal(validateResponse(`it is ${challenge.expectedAnswer}`, challenge.expectedAnswer, challenge.prompt).valid, true);
    assert.equal(validateResponse(`the answer is ${challenge.expectedAnswer}, thanks`, challenge.expectedAnswer, challenge.prompt).valid, true);
    assert.equal(validateResponse(challenge.prompt, challenge.expectedAnswer, challenge.prompt).valid, false);
    assert.equal(validateResponse("Hello! How can I help you today?", challenge.expectedAnswer, challenge.prompt).valid, false);
    assert.match(challenge.prompt, /^[\x00-\x7F]+$/);
    for (const phrase of BANNED) assert.equal(challenge.prompt.includes(phrase), false);
  }
  assert.ok(prompts.size >= 20);
  assert.deepEqual([...categories].sort(), ["arithmetic", "calendar", "fact"]);
});
test("a natural reply that contains the word passes, and a miss or echo does not", () => {
  const prompt = "I'm splitting a bill. What is fourteen plus nine?";
  assert.equal(validateResponse("23", "23", prompt).valid, true);
  assert.equal(validateResponse("it is 23", "23", prompt).valid, true);
  assert.equal(validateResponse("the total comes to 23 dollars", "23", prompt).valid, true);
  assert.equal(validateResponse("twenty three", "23", prompt).valid, true);
  assert.equal(validateResponse("one two three four five six seven eight nine ten eleven", "23", prompt).valid, false);
  assert.equal(validateResponse("", "23", prompt).valid, false);
  assert.equal(validateResponse("22", "23", prompt).valid, false);
  assert.equal(validateResponse(prompt, "23", prompt).valid, false);
  assert.equal(validateResponse("Hello! How can I help you today?", "23", prompt).valid, false);
  assert.equal(validateResponse("Paris.", "paris", "I'm labeling a map. What is the capital of France?").valid, true);
});
