import assert from "node:assert/strict";
import test from "node:test";
import { generateChallenge, probeLibraryCounts, validateResponse } from "./challenge.ts";

const BANNED = [
  "Reply with ONLY that one word",
  "Pick the word that belongs to the given category",
  "Read the passage and answer the question",
  "Category:",
  "Options:",
  "Passage:",
  "A: banana",
  "A: lake",
  "The small dog rested near the garden",
];

test("the probe library stays large", () => {
  const counts = probeLibraryCounts();
  assert.ok(counts.categories >= 24);
  assert.ok(counts.words >= 300);
  assert.ok(counts.categoryFrames >= 24);
  assert.ok(counts.instructionFrames >= 24);
  assert.ok(counts.storyOpeners >= 12);
  assert.ok(counts.factStyles >= 6);
  assert.ok(counts.questionFrames >= 8);
  assert.ok(counts.closers >= 12);
  assert.ok(counts.readingWords >= 60);
});

test("probes look like user messages and still grade one word", () => {
  const prompts = new Set<string>();
  const categories = new Set<string>();
  for (let index = 0; index < 60; index += 1) {
    const challenge = generateChallenge();
    prompts.add(challenge.prompt);
    categories.add(challenge.category);
    assert.match(challenge.expectedAnswer, /^[a-z]+$/);
    assert.match(challenge.prompt, new RegExp(`(^|[^a-z])${challenge.expectedAnswer}([^a-z]|$)`));
    assert.equal(validateResponse(challenge.expectedAnswer, challenge.expectedAnswer).valid, true);
    assert.equal(validateResponse(challenge.prompt, challenge.expectedAnswer).valid, false);
    assert.equal(validateResponse("Hello! How can I help you today?", challenge.expectedAnswer).valid, false);
    for (const phrase of BANNED) assert.equal(challenge.prompt.includes(phrase), false);
  }
  assert.ok(prompts.size >= 20);
  assert.deepEqual([...categories].sort(), ["category_select", "instruction_following", "reading_comprehension"]);
});

test("a short reply that contains the word passes, and a long echo does not", () => {
  assert.equal(validateResponse("the word is mango", "mango").valid, true);
  assert.equal(validateResponse("one two three four five six seven", "six").valid, false);
  assert.equal(validateResponse("", "mango").valid, false);
  assert.equal(validateResponse("piano", "mango").valid, false);
});
