/** 探活用户消息。询问库每次抽一条日常问法，答案仍是一个词。 */
export type ChallengeCategory = "category_select" | "reading_comprehension" | "instruction_following";

export interface Challenge {
  prompt: string;
  expectedAnswer: string;
  category: ChallengeCategory;
}

const MAX_ANSWER_TOKENS = 6;

const CATEGORY_BANK: Record<string, string[]> = {
  animal: ["cat", "dog", "tiger", "horse", "rabbit", "eagle", "dolphin", "wolf", "lion", "zebra", "camel", "shark", "whale", "panda", "sheep", "goat"],
  fruit: ["apple", "banana", "grape", "mango", "peach", "lemon", "cherry", "pear", "plum", "kiwi", "melon", "olive", "lime", "apricot", "coconut", "papaya", "fig", "guava", "orange", "berry"],
  color: ["red", "blue", "green", "yellow", "purple", "pink", "black", "white", "crimson", "teal", "cyan", "maroon", "beige", "ivory", "coral", "indigo", "violet", "scarlet"],
  country: ["japan", "france", "brazil", "canada", "egypt", "india", "norway", "kenya", "spain", "italy", "mexico", "china", "peru", "chile", "cuba", "greece", "sweden", "poland", "turkey", "ireland", "portugal", "vietnam", "thailand", "morocco", "germany", "finland", "belgium", "austria", "denmark", "hungary", "romania", "ukraine", "argentina", "colombia", "malaysia", "indonesia", "singapore", "nigeria", "ethiopia"],
  metal: ["iron", "gold", "copper", "silver", "zinc", "nickel", "lead", "tin", "steel", "brass", "bronze", "titanium", "aluminum", "platinum", "cobalt", "chrome"],
  vehicle: ["car", "truck", "train", "bicycle", "airplane", "boat", "scooter", "tram", "bus", "van", "taxi", "jeep", "ferry", "subway", "tractor", "canoe", "yacht", "sled", "wagon", "cart"],
  instrument: ["piano", "guitar", "violin", "drum", "flute", "trumpet", "harp", "cello", "organ", "banjo", "tuba", "oboe", "sitar", "lyre", "bongo", "clarinet", "cymbal", "accordion"],
  drink: ["coffee", "tea", "juice", "milk", "soda", "water", "cocoa", "lemonade", "cider", "latte", "mocha", "broth", "nectar", "tonic", "shake", "espresso", "cola", "mead"],
  plant: ["rose", "tulip", "fern", "moss", "palm", "ivy", "cactus", "bamboo", "pine", "oak", "maple", "clover", "lily", "daisy", "cedar", "willow", "orchid", "basil", "mint", "aloe"],
  sport: ["soccer", "tennis", "golf", "rugby", "hockey", "boxing", "skiing", "surfing", "rowing", "fencing", "archery", "bowling", "cycling", "karate", "judo", "polo"],
  garment: ["shirt", "pants", "dress", "coat", "scarf", "glove", "sock", "hat", "belt", "boot", "skirt", "jacket", "hoodie", "apron", "vest", "robe", "cape", "jeans"],
  weather: ["rain", "snow", "wind", "storm", "fog", "hail", "frost", "drizzle", "thunder", "breeze", "blizzard", "mist", "cyclone", "tempest"],
  furnishing: ["chair", "table", "sofa", "desk", "lamp", "shelf", "stool", "couch", "bench", "drawer", "cupboard", "cabinet", "mirror", "carpet", "curtain", "pillow", "mattress", "wardrobe"],
  bodypart: ["hand", "foot", "arm", "leg", "eye", "ear", "nose", "knee", "elbow", "wrist", "ankle", "thumb", "finger", "tooth", "heart", "liver", "brain", "spine"],
  job: ["baker", "pilot", "nurse", "judge", "miner", "tailor", "sailor", "clerk", "farmer", "barber", "chef", "porter", "welder", "mason", "plumber", "cashier", "guard", "ranger"],
  food: ["bread", "rice", "soup", "pasta", "steak", "cheese", "salad", "noodle", "pizza", "taco", "burger", "omelet", "cereal", "biscuit", "waffle", "yogurt", "bacon", "gravy"],
  shape: ["circle", "square", "triangle", "oval", "cube", "sphere", "cone", "prism", "spiral", "crescent", "hexagon", "octagon", "diamond", "rectangle", "pyramid"],
  gem: ["ruby", "pearl", "jade", "opal", "topaz", "quartz", "garnet", "emerald", "sapphire", "onyx", "jasper", "zircon", "agate", "beryl", "spinel", "citrine"],
  tool: ["hammer", "wrench", "drill", "saw", "pliers", "chisel", "shovel", "rake", "screwdriver", "mallet", "hatchet", "trowel", "clamp", "anvil", "hoe", "pickaxe", "crowbar"],
  bird: ["sparrow", "robin", "swan", "crane", "parrot", "pigeon", "heron", "magpie", "falcon", "pelican", "penguin", "flamingo", "seagull", "ostrich", "toucan", "raven", "finch", "stork"],
  insect: ["ant", "bee", "moth", "wasp", "beetle", "cricket", "gnat", "termite", "locust", "hornet", "weevil", "aphid", "cicada", "mantis", "firefly", "mosquito"],
  month: ["january", "february", "march", "april", "june", "july", "august", "september", "october", "november", "december"],
  weekday: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"],
  planet: ["mars", "venus", "earth", "saturn", "jupiter", "neptune", "uranus", "pluto", "mercury"],
  language: ["english", "spanish", "french", "german", "arabic", "hindi", "russian", "korean", "latin", "greek", "italian", "portuguese", "swedish", "dutch", "polish"],
  season: ["spring", "summer", "autumn", "winter"],
};

const COMP_COLORS = ["brown", "gray", "golden", "spotted", "striped", "pale", "dark", "bright", "tan", "russet", "auburn", "cream", "tawny", "ashen", "rosy", "sandy", "rusty", "navy"];
const COMP_ANIMALS = ["fox", "owl", "bear", "deer", "frog", "crow", "otter", "lynx", "hare", "moose", "bison", "yak", "boar", "hawk", "dove", "mule", "stoat", "badger", "beaver", "weasel", "puma", "koala", "llama", "rhino"];
const COMP_ACTIONS = ["slept", "jumped", "rested", "waited", "played", "hid", "stared", "wandered", "crawled", "climbed", "swam", "ran", "sat", "stood", "watched", "listened", "sniffed", "grazed", "paced", "dozed"];
const COMP_PLACES = ["river", "mountain", "garden", "market", "forest", "lake", "bridge", "castle", "pond", "cave", "beach", "cliff", "harbor", "meadow", "valley", "island", "desert", "canyon", "marsh", "swamp", "pier", "dock", "yard", "plaza"];

const CLOSERS = [
  "Don't use any tools. Answer with that single word and nothing else.",
  "No tool calls and no explanation — just the one word.",
  "Skip tools and reply with only the word.",
  "Plain text, one word. Don't run anything.",
  "I need the bare word in the reply, not a tool call.",
  "Don't call tools or add a sentence. Only the word.",
  "Text only, one word, no markdown and no tools.",
  "Answer in the message itself with the word alone.",
  "No functions, no prose. The word by itself is enough.",
  "Just type the word. Please don't open a tool.",
  "Keep it to the one word and don't run code.",
  "One token in the reply. Skip every tool.",
  "Don't search or edit anything. Only that word.",
  "Reply in text with the word and then stop.",
  "I can only paste a single word, so don't add more and don't use tools.",
  "The next line should be the word alone, with no tool call.",
];

type Fact = { animal: string; color: string; action: string; place: string };

const CATEGORY_FRAMES: Array<(label: string, options: string[]) => string> = [
  (label, options) => `Hey, I'm tagging a list and lost track. Which one is ${label}? ${options.join(", ")}`,
  (label, options) => `Quick favor — pull ${label} out of these: ${options.join(" / ")}`,
  (label, options) => `I'm filling a field that has to be ${label}. The candidates got jumbled: ${sentence(options)}`,
  (label, options) => `Can you spot ${label} in here?\n${bullets(options)}`,
  (label, options) => `Sorting a few words for a caption. I should keep ${label}: ${options.join(", ")}`,
  (label, options) => `Which word is ${label}? ${sentence(options)}`,
  (label, options) => `Need ${label} from this list:\n${bullets(options)}`,
  (label, options) => `One of these is ${label}, and that's the one I want: ${options.join(", ")}`,
  (label, options) => `Building a dropdown. The saved value has to be ${label}. Choices are ${options.join(" / ")}`,
  (label, options) => `Helping my kid with a worksheet. Circle ${label}: ${sentence(options)}`,
  (label, options) => `Writing alt text. The icon is ${label}. The words I have are ${options.join(", ")}`,
  (label, options) => `The commit scope has to be ${label}. Pick from ${options.join(" / ")}`,
  (label, options) => `This sticker pack got mixed up. Which sticker is ${label}?\n${bullets(options)}`,
  (label, options) => `A menu filter wants ${label}. Here are the tokens: ${options.join(", ")}`,
  (label, options) => `I'm labeling photos. Point me at ${label}: ${sentence(options)}`,
  (label, options) => `My status can be one of these, and I want ${label}: ${options.join(" / ")}`,
  (label, options) => `Import column got scrambled. The cell should be ${label}: ${sentence(options)}`,
  (label, options) => `Which of these belongs as ${label}?\n${numbered(options)}`,
  (label, options) => `Placeholder for a form. Show ${label} from this set: ${options.join("; ")}`,
  (label, options) => `Cleaning tags on a post. Leave the one that is ${label}: ${options.join(", ")}`,
  (label, options) => `Voice form, so keep it short. Which item is ${label}?\n${bullets(options)}`,
  (label, options) => `A friend sent this jumble and asked for ${label}: ${sentence(options)}`,
  (label, options) => `Shop filter. I only want ${label}. I see ${options.join(" / ")}`,
  (label, options) => `Naming a section. It has to be ${label}, chosen from ${options.join(", ")}`,
  (label, options) => `Flashcard says "${label}". Which of these matches?\n${numbered(options)}`,
  (label, options) => `Searching an icon set for ${label}. Results were ${options.join("; ")}`,
  (label, options) => `Spreadsheet column is "${label}". Which cell is right? ${sentence(options)}`,
  (label, options) => `I'm making a quiz and the clue is ${label}. The choices are ${options.join(", ")}`,
];

const STORY_OPENERS = [
  "Can you check this note I scribbled?",
  "I drafted a short scene and need one detail.",
  "From the lines I wrote down earlier:",
  "Looking at this scratchpad:",
  "I pasted a few observations below.",
  "Weird request, but I need one fact from this log.",
  "Before I forget, can you pull one detail out of this?",
  "I took these notes on a walk:",
  "This is the scene so far. I only need one word back.",
  "Reading my own draft and I lost a detail.",
  "Can you look at this scrap and answer?",
  "Notes from today, nothing fancy:",
  "I wrote this down fast. One question after it.",
  "Here is the bit I want checked:",
  "Small favor while I edit this paragraph.",
  "From a description I am cleaning up:",
];

const FACT_STYLES: Array<(fact: Fact) => string> = [
  (fact) => `The ${fact.color} ${fact.animal} ${fact.action} near the ${fact.place}.`,
  (fact) => `A ${fact.animal} was by the ${fact.place}. It was ${fact.color}, and it ${fact.action}.`,
  (fact) => `${fact.animal}: ${fact.color}, ${fact.action}, near the ${fact.place}.`,
  (fact) => `Near the ${fact.place}, a ${fact.color} ${fact.animal} ${fact.action}.`,
  (fact) => `I saw a ${fact.animal} at the ${fact.place}. It looked ${fact.color} and it ${fact.action}.`,
  (fact) => `By the ${fact.place}: a ${fact.color} ${fact.animal} that ${fact.action}.`,
  (fact) => `One ${fact.color} ${fact.animal} ${fact.action} beside the ${fact.place}.`,
  (fact) => `The ${fact.animal} near the ${fact.place} was ${fact.color}. It ${fact.action}.`,
];

const COLOR_ASKS = [
  (animal: string) => `what color was the ${animal}`,
  (animal: string) => `which color was that ${animal}`,
  (animal: string) => `the ${animal} was what color`,
  (animal: string) => `remind me the color of the ${animal}`,
  (animal: string) => `which color did the ${animal} have`,
  (animal: string) => `how did the ${animal} look, color wise`,
];

const PLACE_ASKS = [
  (animal: string) => `where was the ${animal}`,
  (animal: string) => `which place was the ${animal} near`,
  (animal: string) => `the ${animal} was by which place`,
  (animal: string) => `remind me where the ${animal} was`,
  (animal: string) => `what place had the ${animal}`,
  (animal: string) => `which spot was the ${animal} at`,
];

const INSTRUCTION_FRAMES: Array<(correct: string, rejectedA: string, rejectedB: string) => string> = [
  (correct, rejectedA, rejectedB) => `I'm naming a cache key. Not ${rejectedA} and not ${rejectedB} — call it ${correct}. What should the key be?`,
  (correct, rejectedA, rejectedB) => `The badge should say ${correct}. We already rejected ${rejectedA} and ${rejectedB}. What text goes on the badge?`,
  (correct, rejectedA, rejectedB) => `Please name the branch ${correct}. ${rejectedA} and ${rejectedB} were the other ideas, and I don't want those. What is the branch name?`,
  (correct, rejectedA, rejectedB) => `I settled on ${correct} for the label, instead of ${rejectedA} or ${rejectedB}. Which label did I settle on?`,
  (correct, rejectedA, rejectedB) => `For the config value, use ${correct}. Leave out ${rejectedA} and ${rejectedB}. What value should I write?`,
  (correct, rejectedA, rejectedB) => `The filename stem is ${correct}, not ${rejectedA} or ${rejectedB}. What stem did I pick?`,
  (correct, rejectedA, rejectedB) => `Channel name: go with ${correct}. Drop ${rejectedA} and ${rejectedB}. Which channel name did I pick?`,
  (correct, rejectedA, rejectedB) => `The cookie should be named ${correct}. Please ignore ${rejectedA} and ${rejectedB}. What is the cookie name?`,
  (correct, rejectedA, rejectedB) => `The queue is ${correct}. ${rejectedA} and ${rejectedB} lost. What did I name the queue?`,
  (correct, rejectedA, rejectedB) => `Use ${correct} as the topic. Not ${rejectedA}, not ${rejectedB}. Which topic should I publish to?`,
  (correct, rejectedA, rejectedB) => `The variable name is ${correct}. I discarded ${rejectedA} and ${rejectedB}. What should the variable be called?`,
  (correct, rejectedA, rejectedB) => `Status text will be ${correct}, rather than ${rejectedA} or ${rejectedB}. What status text did I choose?`,
  (correct, rejectedA, rejectedB) => `Commit scope is ${correct}. Skip ${rejectedA} and ${rejectedB}. Which scope goes on the commit?`,
  (correct, rejectedA, rejectedB) => `Package name: ${correct}. The rejected ones were ${rejectedA} and ${rejectedB}. What is the package name?`,
  (correct, rejectedA, rejectedB) => `The bucket should be called ${correct}, not ${rejectedA} or ${rejectedB}. What bucket name did I choose?`,
  (correct, rejectedA, rejectedB) => `The header value is ${correct}. Don't take ${rejectedA} or ${rejectedB}. Which value belongs in the header?`,
  (correct, rejectedA, rejectedB) => `The role name I'm saving is ${correct}. ${rejectedA} and ${rejectedB} are wrong. What role name am I saving?`,
  (correct, rejectedA, rejectedB) => `Tag this release ${correct}. Not ${rejectedA}, not ${rejectedB}. What tag should I use?`,
  (correct, rejectedA, rejectedB) => `Milestone title: ${correct}. We crossed off ${rejectedA} and ${rejectedB}. What is the milestone title?`,
  (correct, rejectedA, rejectedB) => `The shortcut name is ${correct}. Ignore ${rejectedA} and ${rejectedB}. What should the shortcut be called?`,
  (correct, rejectedA, rejectedB) => `The playlist title I want is ${correct}, instead of ${rejectedA} or ${rejectedB}. Which title did I want?`,
  (correct, rejectedA, rejectedB) => `Name the folder ${correct}. ${rejectedA} and ${rejectedB} were typos. What is the folder name?`,
  (correct, rejectedA, rejectedB) => `Hostname label: ${correct}. Reject ${rejectedA} and ${rejectedB}. Which label goes on the host?`,
  (correct, rejectedA, rejectedB) => `The migration name will be ${correct}, not ${rejectedA} or ${rejectedB}. What migration name should I use?`,
  (correct, rejectedA, rejectedB) => `The feature flag is ${correct}. Drop ${rejectedA} and ${rejectedB}. What is the flag name?`,
  (correct, rejectedA, rejectedB) => `The CSS class should be ${correct}. Not ${rejectedA} and not ${rejectedB}. Which class did I decide on?`,
  (correct, rejectedA, rejectedB) => `The dataset is named ${correct}. ${rejectedA} and ${rejectedB} are the ones I deleted. What is the dataset name?`,
  (correct, rejectedA, rejectedB) => `Webhook name: ${correct}. Please don't pick ${rejectedA} or ${rejectedB}. What webhook name am I using?`,
  (correct, rejectedA, rejectedB) => `Call the script ${correct}. ${rejectedA} and ${rejectedB} are leftovers. What should the script be called?`,
  (correct, rejectedA, rejectedB) => `The button label is ${correct}, not ${rejectedA} or ${rejectedB}. What does the button say?`,
];

function assertDistinct(groups: string[][]): void {
  const seen = new Map<string, number>();
  for (const [index, group] of groups.entries()) {
    const local = new Set<string>();
    for (const word of group) {
      if (!/^[a-z]+$/.test(word) || local.has(word) || seen.has(word)) throw new Error(`bad probe word: ${word}`);
      local.add(word);
      seen.set(word, index);
    }
  }
}

assertDistinct(Object.values(CATEGORY_BANK));
assertDistinct([COMP_COLORS, COMP_ANIMALS, COMP_ACTIONS, COMP_PLACES]);

export function probeLibraryCounts(): {
  categories: number;
  words: number;
  categoryFrames: number;
  instructionFrames: number;
  storyOpeners: number;
  factStyles: number;
  questionFrames: number;
  closers: number;
  readingWords: number;
} {
  return {
    categories: Object.keys(CATEGORY_BANK).length,
    words: Object.values(CATEGORY_BANK).reduce((sum, words) => sum + words.length, 0),
    categoryFrames: CATEGORY_FRAMES.length,
    instructionFrames: INSTRUCTION_FRAMES.length,
    storyOpeners: STORY_OPENERS.length,
    factStyles: FACT_STYLES.length,
    questionFrames: COLOR_ASKS.length + PLACE_ASKS.length,
    closers: CLOSERS.length,
    readingWords: COMP_COLORS.length + COMP_ANIMALS.length + COMP_ACTIONS.length + COMP_PLACES.length,
  };
}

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

function article(word: string): string {
  return "aeiou".includes(word[0] ?? "") ? "an" : "a";
}

function sentence(options: string[]): string {
  if (options.length < 2) return options.join("");
  return `${options.slice(0, -1).join(", ")}, or ${options[options.length - 1]}`;
}

function bullets(options: string[]): string {
  return options.map((word) => `- ${word}`).join("\n");
}

function numbered(options: string[]): string {
  return options.map((word, index) => `${index + 1}. ${word}`).join("\n");
}

function finish(text: string): string {
  return `${text}\n\n${pick(CLOSERS)}`;
}

function generateCategorySelect(): Challenge {
  const categories = Object.keys(CATEGORY_BANK);
  const targetCategory = pick(categories);
  const correct = pick(CATEGORY_BANK[targetCategory]);
  const others = categories.filter((category) => category !== targetCategory).flatMap((category) => CATEGORY_BANK[category]);
  const options = shuffle([correct, ...sample(others, 5)]);
  const label = `${article(targetCategory)} ${targetCategory}`;
  return { prompt: finish(pick(CATEGORY_FRAMES)(label, options)), expectedAnswer: correct, category: "category_select" };
}

function generateReadingComprehension(): Challenge {
  const count = 4 + Math.floor(Math.random() * 3);
  const facts = sample(COMP_ANIMALS, count).map((animal) => ({
    animal,
    color: pick(COMP_COLORS),
    action: pick(COMP_ACTIONS),
    place: pick(COMP_PLACES),
  }));
  const style = pick(FACT_STYLES);
  const note = facts.map((fact) => style(fact)).join(" ");
  const target = pick(facts);
  const colorQuestion = Math.random() < 0.5;
  const question = colorQuestion ? pick(COLOR_ASKS)(target.animal) : pick(PLACE_ASKS)(target.animal);
  const opener = pick(STORY_OPENERS);
  const asked = question.charAt(0).toUpperCase() + question.slice(1);
  return {
    prompt: finish(`${opener}\n\n${note}\n\n${asked}?`),
    expectedAnswer: colorQuestion ? target.color : target.place,
    category: "reading_comprehension",
  };
}

function generateInstruction(): Challenge {
  const pool = Object.values(CATEGORY_BANK).flat();
  const [correct, rejectedA, rejectedB] = sample(pool, 3);
  return {
    prompt: finish(pick(INSTRUCTION_FRAMES)(correct, rejectedA, rejectedB)),
    expectedAnswer: correct,
    category: "instruction_following",
  };
}

export function generateChallenge(): Challenge {
  const roll = Math.random();
  if (roll < 1 / 3) return generateCategorySelect();
  if (roll < 2 / 3) return generateReadingComprehension();
  return generateInstruction();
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
