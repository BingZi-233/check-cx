import assert from "node:assert/strict";
import test from "node:test";
import { generateChallenge, probeLibraryCounts, validateResponse } from "./challenge.ts";
const BANNED = [
  "Reply with ONLY that one word",
  "Pick the word that belongs to the given category",
  "Read the passage and answer the question",
  "Don't use any tools",
  "Answer with that single word",
  "nothing else",
  "No tool calls",
  "just the one word",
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
    assert.equal(validateResponse(challenge.expectedAnswer, challenge.expectedAnswer, challenge.prompt).valid, true);
    assert.equal(validateResponse(`it is ${challenge.expectedAnswer}`, challenge.expectedAnswer, challenge.prompt).valid, true);
    assert.equal(validateResponse(challenge.prompt, challenge.expectedAnswer, challenge.prompt).valid, false);
    assert.equal(validateResponse("Hello! How can I help you today?", challenge.expectedAnswer, challenge.prompt).valid, false);
    assert.match(challenge.prompt, /^[\x00-\x7F]+$/);
    for (const phrase of BANNED) assert.equal(challenge.prompt.includes(phrase), false);
  }
  assert.ok(prompts.size >= 20);
  assert.deepEqual([...categories].sort(), ["category_select", "instruction_following", "reading_comprehension"]);
});
test("a short reply that contains the word passes, and a long echo does not", () => {
  assert.equal(validateResponse("the word is mango", "mango").valid, true);
  assert.equal(validateResponse("one two three four five six seven eight nine", "six").valid, false);
  assert.equal(validateResponse("", "mango").valid, false);
  assert.equal(validateResponse("piano", "mango").valid, false);
  assert.equal(validateResponse("the fruit i bought is apple", "apple", "I'm writing a grocery list. The fruit I bought is apple. What word should I put on that line?").valid, false);
});
