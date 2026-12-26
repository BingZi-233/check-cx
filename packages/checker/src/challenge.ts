/** 探活用户消息。英文自洽短问，答案不写进题目。 */
export type ChallengeCategory = "arithmetic" | "calendar" | "fact";
export interface Challenge {
  prompt: string;
  expectedAnswer: string;
  category: ChallengeCategory;
}
const NUMBER_WORDS = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty",
];
const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const FACTS: Array<{ prompt: string; expectedAnswer: string }> = [
  { prompt: "I'm labeling a map. What is the capital of France?", expectedAnswer: "paris" },
  { prompt: "Quick geography check. What is the capital of Japan?", expectedAnswer: "tokyo" },
  { prompt: "I'm filling a travel form. What is the capital of Italy?", expectedAnswer: "rome" },
  { prompt: "One detail for a quiz card. What is the capital of Spain?", expectedAnswer: "madrid" },
  { prompt: "I'm writing a country note. What is the capital of Egypt?", expectedAnswer: "cairo" },
  { prompt: "Can you settle this for my notes? What is the capital of Canada?", expectedAnswer: "ottawa" },
  { prompt: "I'm updating a classroom sheet. What is the capital of Australia?", expectedAnswer: "canberra" },
  { prompt: "A friend asked me this. What is the capital of Kenya?", expectedAnswer: "nairobi" },
  { prompt: "I'm checking a science note. What do you get when water freezes?", expectedAnswer: "ice" },
  { prompt: "Kitchen question while I cook. What is boiling water turning into?", expectedAnswer: "steam" },
  { prompt: "I'm writing a garden label. Which insect makes honey?", expectedAnswer: "bees" },
  { prompt: "Shape question for a sketch. How many sides does a triangle have?", expectedAnswer: "3" },
  { prompt: "I'm drawing a game board. How many sides does a hexagon have?", expectedAnswer: "6" },
  { prompt: "Quick count for a sign sketch. How many sides does a stop sign have?", expectedAnswer: "8" },
  { prompt: "I'm converting a timer. How many minutes are in one hour?", expectedAnswer: "60" },
  { prompt: "Calendar math for a planner. How many hours are in one day?", expectedAnswer: "24" },
  { prompt: "I'm filling a week grid. How many days are in one week?", expectedAnswer: "7" },
  { prompt: "Year planner question. How many months are in one year?", expectedAnswer: "12" },
  { prompt: "I'm checking a bug drawing. How many legs does a spider have?", expectedAnswer: "8" },
  { prompt: "Paint mixing note. Which color do blue and yellow make?", expectedAnswer: "green" },
  { prompt: "Word check for a caption. What is the opposite of hot?", expectedAnswer: "cold" },
  { prompt: "I'm labeling a diagram. What is the opposite of up?", expectedAnswer: "down" },
  { prompt: "Direction note for a sketch. What is the opposite of left?", expectedAnswer: "right" },
  { prompt: "Month list check. What is the first month of the year?", expectedAnswer: "january" },
  { prompt: "I'm closing a yearly sheet. What is the last month of the year?", expectedAnswer: "december" },
  { prompt: "Planet note for a kid. Which planet do we live on?", expectedAnswer: "earth" },
  { prompt: "Sky question while I write. What is the closest star to Earth?", expectedAnswer: "sun" },
  { prompt: "Color note for a drawing. What color is fresh snow?", expectedAnswer: "white" },
  { prompt: "I'm labeling a fruit bowl. What color is a ripe banana?", expectedAnswer: "yellow" },
  { prompt: "Animal fact for a card. What is the largest mammal?", expectedAnswer: "whale" },
];
const ARITHMETIC_FRAMES: Array<(left: string, right: string, op: string) => string> = [
  (left, right, op) => `I'm splitting a bill. What is ${left} ${op} ${right}?`,
  (left, right, op) => `Quick math while I write this. What is ${left} ${op} ${right}?`,
  (left, right, op) => `Can you help me finish this total? What is ${left} ${op} ${right}?`,
  (left, right, op) => `I lost my place in the sum. What is ${left} ${op} ${right}?`,
  (left, right, op) => `Checking a receipt line. What is ${left} ${op} ${right}?`,
  (left, right, op) => `One number for my notes. What is ${left} ${op} ${right}?`,
];
const CALENDAR_FRAMES: Array<(day: string, ask: string) => string> = [
  (day, ask) => `If today is ${day}, ${ask}?`,
  (day, ask) => `I'm filling a planner. If today is ${day}, ${ask}?`,
  (day, ask) => `Quick calendar check. If today is ${day}, ${ask}?`,
  (day, ask) => `I mixed up the dates. If today is ${day}, ${ask}?`,
  (day, ask) => `Help me confirm the weekday. If today is ${day}, ${ask}?`,
  (day, ask) => `One date question for my notes. If today is ${day}, ${ask}?`,
];
function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}
function numberWord(value: number): string {
  const word = NUMBER_WORDS[value];
  if (!word) throw new Error(`bad probe number: ${value}`);
  return word;
}
function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}
function tokens(text: string): string[] {
  const normalized = normalize(text);
  return normalized ? normalized.split(" ") : [];
}
function numberPhrase(value: number): string[] {
  if (value >= 0 && value < NUMBER_WORDS.length) return [NUMBER_WORDS[value]];
  const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  if (value > 20 && value < 100) {
    const ten = tens[Math.floor(value / 10)];
    const one = value % 10;
    return one ? [ten, NUMBER_WORDS[one]] : [ten];
  }
  return [];
}
function hasPhrase(haystack: string[], phrase: string[]): boolean {
  if (phrase.length === 0 || phrase.length > haystack.length) return false;
  for (let index = 0; index <= haystack.length - phrase.length; index += 1) {
    if (phrase.every((token, offset) => haystack[index + offset] === token)) return true;
  }
  return false;
}
function answerAppears(text: string, expectedAnswer: string): boolean {
  const reply = tokens(text);
  const expected = tokens(expectedAnswer);
  if (expected.length > 0 && expected.every((token) => reply.includes(token))) return true;
  if (expectedAnswer === "bees" && reply.includes("bee")) return true;
  if (!/^[0-9]+$/.test(expectedAnswer)) return false;
  return hasPhrase(reply, numberPhrase(Number(expectedAnswer)));
}
function assertChallenge(challenge: Challenge): Challenge {
  if (!/^[a-z0-9]+$/.test(challenge.expectedAnswer)) throw new Error(`bad probe answer: ${challenge.expectedAnswer}`);
  if (!/^[\x00-\x7F]+$/.test(challenge.prompt)) throw new Error("probe prompt must be ASCII");
  if (tokens(challenge.prompt).includes(challenge.expectedAnswer)) throw new Error(`probe answer leaked into prompt: ${challenge.expectedAnswer}`);
  return challenge;
}
for (const fact of FACTS) {
  assertChallenge({ ...fact, category: "fact" });
  if (answerAppears(fact.prompt, fact.expectedAnswer)) throw new Error(`probe answer leaked into prompt: ${fact.expectedAnswer}`);
}
export function probeLibraryCounts(): {
  facts: number;
  arithmeticFrames: number;
  calendarFrames: number;
  days: number;
  numberWords: number;
} {
  return {
    facts: FACTS.length,
    arithmeticFrames: ARITHMETIC_FRAMES.length,
    calendarFrames: CALENDAR_FRAMES.length,
    days: DAYS.length,
    numberWords: NUMBER_WORDS.length,
  };
}
function generateArithmetic(): Challenge {
  const frames = ARITHMETIC_FRAMES;
  const roll = Math.random();
  if (roll < 0.5) {
    const left = 2 + Math.floor(Math.random() * 11);
    const right = 2 + Math.floor(Math.random() * 11);
    return assertChallenge({
      prompt: pick(frames)(numberWord(left), numberWord(right), "plus"),
      expectedAnswer: String(left + right),
      category: "arithmetic",
    });
  }
  if (roll < 0.8) {
    const right = 2 + Math.floor(Math.random() * 7);
    const left = right + 2 + Math.floor(Math.random() * 9);
    return assertChallenge({
      prompt: pick(frames)(numberWord(left), numberWord(right), "minus"),
      expectedAnswer: String(left - right),
      category: "arithmetic",
    });
  }
  const left = 2 + Math.floor(Math.random() * 8);
  const right = 2 + Math.floor(Math.random() * 8);
  return assertChallenge({
    prompt: pick(frames)(numberWord(left), numberWord(right), "times"),
    expectedAnswer: String(left * right),
    category: "arithmetic",
  });
}
function generateCalendar(): Challenge {
  const index = Math.floor(Math.random() * DAYS.length);
  const next = Math.random() < 0.5;
  const day = DAYS[index];
  const expectedAnswer = next ? DAYS[(index + 1) % DAYS.length] : DAYS[(index + 6) % DAYS.length];
  const ask = next ? "what day comes next" : "what day was yesterday";
  return assertChallenge({
    prompt: pick(CALENDAR_FRAMES)(day, ask),
    expectedAnswer,
    category: "calendar",
  });
}
function generateFact(): Challenge {
  const fact = pick(FACTS);
  return assertChallenge({ prompt: fact.prompt, expectedAnswer: fact.expectedAnswer, category: "fact" });
}
export function generateChallenge(): Challenge {
  const roll = Math.random();
  if (roll < 1 / 3) return generateArithmetic();
  if (roll < 2 / 3) return generateCalendar();
  return generateFact();
}
export function validateResponse(response: string, expectedAnswer: string, prompt = ""): { valid: boolean; normalized: string | null } {
  if (!response || !expectedAnswer) return { valid: false, normalized: null };
  const normalized = normalize(response);
  if (!normalized) return { valid: false, normalized: null };
  const display = normalized.length > 80 ? `${normalized.slice(0, 80)}…` : normalized;
  if (prompt && normalized === normalize(prompt)) return { valid: false, normalized: display };
  return { valid: answerAppears(normalized, expectedAnswer), normalized: display };
}
