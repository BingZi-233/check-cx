export type ChallengeCategory = "category_select" | "reading_comprehension";

export interface Challenge {
  prompt: string;
  expectedAnswer: string;
  category: ChallengeCategory;
}

const MAX_ANSWER_TOKENS = 6;

const CATEGORY_BANK: Record<string, string[]> = {
  animal: ["cat", "dog", "tiger", "horse", "rabbit", "eagle", "dolphin", "wolf"],
  fruit: ["apple", "banana", "grape", "mango", "peach", "lemon", "cherry", "pear"],
  color: ["red", "blue", "green", "yellow", "purple", "pink", "black", "white"],
  country: ["japan", "france", "brazil", "canada", "egypt", "india", "norway", "kenya"],
  metal: ["iron", "gold", "copper", "silver", "zinc", "nickel", "lead", "tin"],
  vehicle: ["car", "truck", "train", "bicycle", "airplane", "boat", "scooter", "tram"],
  instrument: ["piano", "guitar", "violin", "drum", "flute", "trumpet", "harp", "cello"],
  drink: ["coffee", "tea", "juice", "milk", "soda", "water", "cocoa", "lemonade"],
};

const COMP_COLORS = ["brown", "gray", "golden", "spotted", "striped", "pale", "dark", "bright"];
const COMP_ANIMALS = ["fox", "owl", "bear", "deer", "frog", "crow", "otter", "lynx"];
const COMP_ACTIONS = ["slept", "jumped", "rested", "waited", "played", "hid", "stared", "wandered"];
const COMP_PLACES = ["river", "mountain", "garden", "market", "forest", "lake", "bridge", "castle"];

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function sample<T>(items: readonly T[], count: number): T[] {
  const pool = [...items];
  const result: T[] = [];
  while (result.length < count && pool.length > 0) {
    result.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  return result;
}

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

function generateCategorySelect(): Challenge {
  const categories = Object.keys(CATEGORY_BANK);
  const targetCategory = pick(categories);
  const correct = pick(CATEGORY_BANK[targetCategory]);
  const others = categories.filter((category) => category !== targetCategory).flatMap((category) => CATEGORY_BANK[category]);
  const options = shuffle([correct, ...sample(others, 5)]);
  const prompt = `Pick the word that belongs to the given category. Reply with ONLY that one word.

Category: fruit
Options: car, banana, iron, blue, dog
A: banana

Category: ${targetCategory}
Options: ${options.join(", ")}
A:`;
  return { prompt, expectedAnswer: correct, category: "category_select" };
}

function generateReadingComprehension(): Challenge {
  const count = 6 + Math.floor(Math.random() * 2);
  const facts = sample(COMP_ANIMALS, count).map((animal) => ({
    animal,
    color: pick(COMP_COLORS),
    action: pick(COMP_ACTIONS),
    place: pick(COMP_PLACES),
  }));
  const passage = facts.map((fact) => `The ${fact.color} ${fact.animal} ${fact.action} near the ${fact.place}.`).join(" ");
  const target = pick(facts);
  const ask = pick([
    { question: `What color was the ${target.animal}?`, answer: target.color },
    { question: `Where was the ${target.animal}?`, answer: target.place },
  ]);
  const prompt = `Read the passage and answer the question with ONLY one word.

Passage: The small dog rested near the garden. The happy cat slept near the lake.
Question: Where was the cat?
A: lake

Passage: ${passage}
Question: ${ask.question}
A:`;
  return { prompt, expectedAnswer: ask.answer, category: "reading_comprehension" };
}

export function generateChallenge(): Challenge {
  return Math.random() < 0.5 ? generateCategorySelect() : generateReadingComprehension();
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

export function validateResponse(response: string, expectedAnswer: string): { valid: boolean; normalized: string | null } {
  if (!response || !expectedAnswer) return { valid: false, normalized: null };
  const normalized = normalize(response);
  if (!normalized) return { valid: false, normalized: null };
  const expected = normalize(expectedAnswer);
  const tokens = normalized.split(" ");
  const display = normalized.length > 80 ? `${normalized.slice(0, 80)}…` : normalized;
  return { valid: tokens.length <= MAX_ANSWER_TOKENS && tokens.some((token) => token === expected), normalized: display };
}
