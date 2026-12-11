export type ChallengeCategory =
  | "category_select"
  | "reading_comprehension"
  | "state_tracking"
  | "logical_implication"
  | "instruction_following";

export interface Challenge {
  prompt: string;
  expectedAnswer: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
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
const STORY_NAMES = ["Lina", "Marco", "Nina", "Otto", "Sara", "Felix", "Maya", "Hugo"];
const NONCE_WORDS = ["zorps", "blims", "taks", "mogs", "fends", "quels", "dravs", "wibs"];
const SPELL_WORDS = ["amber", "stone", "cloud", "river", "falcon", "silver", "garden", "planet", "harbor", "meadow", "copper", "velvet"];
const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth"];
const NUMBER_WORDS: Record<string, string> = {
  "1": "one", "2": "two", "3": "three", "4": "four", "5": "five",
  "6": "six", "7": "seven", "8": "eight", "9": "nine", "10": "ten",
  "11": "eleven", "12": "twelve", "13": "thirteen", "14": "fourteen", "15": "fifteen",
  "16": "sixteen", "17": "seventeen", "18": "eighteen", "19": "nineteen", "20": "twenty",
};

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

function pluralize(word: string): string {
  if (word.endsWith("ch") || word.endsWith("s")) return `${word}es`;
  if (word.endsWith("y")) return `${word.slice(0, -1)}ies`;
  return `${word}s`;
}

function pluralFor(word: string, count: number): string {
  return count === 1 ? word : pluralize(word);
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
  return { prompt, expectedAnswer: correct, difficulty: 1, category: "category_select" };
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
  return { prompt, expectedAnswer: ask.answer, difficulty: 2, category: "reading_comprehension" };
}

function generateStateTracking(): Challenge {
  const owner = pick(STORY_NAMES);
  const item = pick(CATEGORY_BANK.fruit);
  const partner = pick(STORY_NAMES.filter((name) => name !== owner));
  let count = 3 + Math.floor(Math.random() * 8);
  const sentences = [`${owner} had ${count} ${pluralFor(item, count)}.`];
  const opCount = 2 + Math.floor(Math.random() * 2);
  for (let index = 0; index < opCount; index += 1) {
    const delta = 1 + Math.floor(Math.random() * 5);
    const op = pick(["give", "buy", "find"] as const);
    if (op === "give" && count - delta >= 1) {
      count -= delta;
      sentences.push(`${owner} gave ${delta} to ${partner}.`);
    } else if (op !== "give" && count + delta <= 20) {
      count += delta;
      sentences.push(op === "buy" ? `${owner} bought ${delta} more at the market.` : `${owner} found ${delta} near the river.`);
    }
  }
  const prompt = `Track the quantity step by step, then answer with ONLY the numeral.

Story: Anna had 4 pears. Anna gave 1 to Ben. Anna bought 2 more at the market.
Question: How many pears does Anna have now?
A: 5

Story: ${sentences.join(" ")}
Question: How many ${pluralize(item)} does ${owner} have now?
A:`;
  return { prompt, expectedAnswer: String(count), difficulty: 3, category: "state_tracking" };
}

function generateLogicalImplication(): Challenge {
  const [a, b, c] = sample(NONCE_WORDS, 3);
  const name = pick(STORY_NAMES);
  const singular = (word: string) => word.slice(0, -1);
  const form = pick([
    { premise: `All ${a} are ${b}. ${name} is a ${singular(a)}.`, question: `Is ${name} a ${singular(b)}?`, answer: "yes" },
    { premise: `No ${a} are ${b}. ${name} is a ${singular(a)}.`, question: `Is ${name} a ${singular(b)}?`, answer: "no" },
    { premise: `All ${a} are ${b}. All ${b} are ${c}. ${name} is a ${singular(a)}.`, question: `Is ${name} a ${singular(c)}?`, answer: "yes" },
    { premise: `All ${a} are ${b}. No ${b} are ${c}. ${name} is a ${singular(a)}.`, question: `Is ${name} a ${singular(c)}?`, answer: "no" },
  ]);
  const prompt = `Answer the question based ONLY on the given statements. Reply with ONLY yes or no.

Statements: All zorps are blims. Tiko is a zorp.
Question: Is Tiko a blim?
A: yes

Statements: ${form.premise}
Question: ${form.question}
A:`;
  return { prompt, expectedAnswer: form.answer, difficulty: 4, category: "logical_implication" };
}

function generateInstructionFollowing(): Challenge {
  const words = sample(SPELL_WORDS, 6);
  const index = Math.floor(Math.random() * words.length);
  const reversed = words[index].split("").reverse().join("");
  const prompt = `Follow the instruction exactly. Reply with ONLY the final word.

Instruction: Take the second word of "cloud river amber stone pine falcon" and spell it backwards.
A: revir

Instruction: Take the ${ORDINALS[index]} word of "${words.join(" ")}" and spell it backwards.
A:`;
  return { prompt, expectedAnswer: reversed, difficulty: 5, category: "instruction_following" };
}

export function generateChallenge(): Challenge {
  const roll = Math.random();
  if (roll < 0.4) return generateCategorySelect();
  if (roll < 0.8) return generateReadingComprehension();
  if (roll < 0.88) return generateStateTracking();
  if (roll < 0.94) return generateLogicalImplication();
  return generateInstructionFollowing();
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
  const accepted = new Set([expected]);
  if (/^\d+$/.test(expected) && NUMBER_WORDS[expected]) accepted.add(NUMBER_WORDS[expected]);
  const display = normalized.length > 80 ? `${normalized.slice(0, 80)}…` : normalized;
  return { valid: tokens.length <= MAX_ANSWER_TOKENS && tokens.some((token) => accepted.has(token)), normalized: display };
}
