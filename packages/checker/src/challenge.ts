/** 探活用户消息。询问库每次抽一条英文日常问法，答案仍是一个词。 */
export type ChallengeCategory = "category_select" | "reading_comprehension" | "instruction_following";
export interface Challenge {
  prompt: string;
  expectedAnswer: string;
  category: ChallengeCategory;
}
const MAX_ANSWER_TOKENS = 8;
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
type Fact = { animal: string; color: string; action: string; place: string };
const CATEGORY_FRAMES: Array<(correct: string, category: string) => string> = [
  (correct, category) => `I'm writing a grocery list. The ${category} I bought is ${correct}. What word should I put on that line?`,
  (correct, category) => `Can you remind me of the ${category} from my note? I wrote ${correct}.`,
  (correct, category) => `I need the ${category} name for a label. The one I chose is ${correct}. Which word is that?`,
  (correct, category) => `My shopping note says the ${category} is ${correct}. What did I write?`,
  (correct, category) => `I'm filling a form field for ${category}. The value I saved is ${correct}. What goes in the field?`,
  (correct, category) => `Quick reminder from this morning: the ${category} on my list is ${correct}. Which word was that?`,
  (correct, category) => `I'm labeling a photo of ${article(category)} ${category}. The caption I want is ${correct}. What should the caption say?`,
  (correct, category) => `The ${category} I picked for dinner is ${correct}. Can you tell me that word again?`,
  (correct, category) => `I jotted one ${category} in my notebook: ${correct}. What word did I jot?`,
  (correct, category) => `For the ${category} column, I entered ${correct}. Which word did I enter?`,
  (correct, category) => `I'm packing and the ${category} I set aside is ${correct}. What did I set aside?`,
  (correct, category) => `My kid asked me to remember ${article(category)} ${category}. I wrote ${correct} on a sticky note. What does the note say?`,
  (correct, category) => `The recipe card lists one ${category}, ${correct}. Which word is on the card?`,
  (correct, category) => `I told a friend the ${category} I meant was ${correct}. What word did I tell them?`,
  (correct, category) => `On the whiteboard I wrote the ${category} ${correct}. What word is on the board?`,
  (correct, category) => `I'm updating a shared list. The ${category} line should stay ${correct}. Which word stays?`,
  (correct, category) => `The ${category} I mentioned in the chat was ${correct}. Can you repeat that word?`,
  (correct, category) => `I saved ${article(category)} ${category} in my phone as ${correct}. What did I save?`,
  (correct, category) => `For today's ${category}, I settled on ${correct}. Which word did I settle on?`,
  (correct, category) => `The note by the fridge says ${category}: ${correct}. What word follows the colon?`,
  (correct, category) => `I'm checking my list before I leave. The ${category} I need is ${correct}. What word do I need?`,
  (correct, category) => `I circled one ${category} in the catalog, ${correct}. Which word did I circle?`,
  (correct, category) => `My calendar note for the ${category} just says ${correct}. What does it say?`,
  (correct, category) => `I asked the shop for ${article(category)} ${category} and wrote ${correct} on the slip. What word is on the slip?`,
];
const STORY_OPENERS = [
  "Can you check this note I scribbled?",
  "I drafted a short scene and need one detail.",
  "From the lines I wrote down earlier:",
  "Looking at this scratchpad:",
  "I pasted a few observations below.",
  "Before I forget, can you pull one detail out of this?",
  "I took these notes on a walk:",
  "This is the scene so far.",
  "Reading my own draft and I lost a detail.",
  "Can you look at this scrap and answer?",
  "Notes from today:",
  "I wrote this down fast. One question after it.",
  "Here is the bit I want checked:",
  "Small favor while I edit this paragraph.",
  "From a description I am cleaning up:",
  "I copied this from my notebook:",
];
const FACT_STYLES: Array<(fact: Fact) => string> = [
  (fact) => `The ${fact.color} ${fact.animal} ${fact.action} near the ${fact.place}.`,
  (fact) => `${article(fact.animal) === "an" ? "An" : "A"} ${fact.animal} was by the ${fact.place}. It was ${fact.color}, and it ${fact.action}.`,
  (fact) => `${fact.animal}: ${fact.color}, ${fact.action}, near the ${fact.place}.`,
  (fact) => `Near the ${fact.place}, ${article(fact.color)} ${fact.color} ${fact.animal} ${fact.action}.`,
  (fact) => `I saw ${article(fact.animal)} ${fact.animal} at the ${fact.place}. It looked ${fact.color} and it ${fact.action}.`,
  (fact) => `By the ${fact.place}: ${article(fact.color)} ${fact.color} ${fact.animal} that ${fact.action}.`,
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
const INSTRUCTION_FRAMES: Array<(correct: string) => string> = [
  (correct) => `I'm naming a cache key. I already chose ${correct}. What should the key be?`,
  (correct) => `The badge should say ${correct}. What text goes on the badge?`,
  (correct) => `Please use ${correct} as the branch name. What is the branch name?`,
  (correct) => `I settled on ${correct} for the label. Which label did I settle on?`,
  (correct) => `For the config value, use ${correct}. What value should I write?`,
  (correct) => `The filename stem is ${correct}. What stem did I pick?`,
  (correct) => `Channel name: go with ${correct}. Which channel name did I pick?`,
  (correct) => `The cookie should be named ${correct}. What is the cookie name?`,
  (correct) => `The queue is ${correct}. What did I name the queue?`,
  (correct) => `Use ${correct} as the topic. Which topic should I publish to?`,
  (correct) => `The variable name is ${correct}. What should the variable be called?`,
  (correct) => `Status text will be ${correct}. What status text did I choose?`,
  (correct) => `Commit scope is ${correct}. Which scope goes on the commit?`,
  (correct) => `Package name: ${correct}. What is the package name?`,
  (correct) => `The bucket should be called ${correct}. What bucket name did I choose?`,
  (correct) => `The header value is ${correct}. Which value belongs in the header?`,
  (correct) => `The role name I'm saving is ${correct}. What role name am I saving?`,
  (correct) => `Tag this release ${correct}. What tag should I use?`,
  (correct) => `Milestone title: ${correct}. What is the milestone title?`,
  (correct) => `The shortcut name is ${correct}. What should the shortcut be called?`,
  (correct) => `The playlist title I want is ${correct}. Which title did I want?`,
  (correct) => `Name the folder ${correct}. What is the folder name?`,
  (correct) => `Hostname label: ${correct}. Which label goes on the host?`,
  (correct) => `The migration name will be ${correct}. What migration name should I use?`,
  (correct) => `The feature flag is ${correct}. What is the flag name?`,
  (correct) => `The CSS class should be ${correct}. Which class did I decide on?`,
  (correct) => `The dataset is named ${correct}. What is the dataset name?`,
  (correct) => `Webhook name: ${correct}. What webhook name am I using?`,
  (correct) => `Call the script ${correct}. What should the script be called?`,
  (correct) => `The button label is ${correct}. What does the button say?`,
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
    readingWords: COMP_COLORS.length + COMP_ANIMALS.length + COMP_ACTIONS.length + COMP_PLACES.length,
  };
}
function article(word: string): string {
  return "aeiou".includes(word[0] ?? "") ? "an" : "a";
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
function generateCategorySelect(): Challenge {
  const category = pick(Object.keys(CATEGORY_BANK));
  const correct = pick(CATEGORY_BANK[category]);
  return { prompt: pick(CATEGORY_FRAMES)(correct, category), expectedAnswer: correct, category: "category_select" };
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
    prompt: `${opener}\n\n${note}\n\n${asked}?`,
    expectedAnswer: colorQuestion ? target.color : target.place,
    category: "reading_comprehension",
  };
}
function generateInstruction(): Challenge {
  const pool = Object.values(CATEGORY_BANK).flat();
  const correct = pick(pool);
  return {
    prompt: pick(INSTRUCTION_FRAMES)(correct),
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
export function validateResponse(response: string, expectedAnswer: string, prompt = ""): { valid: boolean; normalized: string | null } {
  if (!response || !expectedAnswer) return { valid: false, normalized: null };
  const normalized = normalize(response);
  if (!normalized) return { valid: false, normalized: null };
  const expected = normalize(expectedAnswer);
  const tokens = normalized.split(" ");
  const display = normalized.length > 80 ? `${normalized.slice(0, 80)}…` : normalized;
  const copied = Boolean(prompt) && normalized !== expected && normalize(prompt).includes(normalized);
  return { valid: !copied && tokens.length <= MAX_ANSWER_TOKENS && tokens.some((token) => token === expected), normalized: display };
}
