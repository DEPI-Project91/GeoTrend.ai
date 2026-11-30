import {
  cityOptions,
  compoundOptions,
  compoundSubArea,
  emptyFlags,
  findRegionForCity,
  regionOptions,
  subAreaOptions,
  type FlagKey,
  type PropertyFlags,
} from "@/features/prediction/schema";
import type { ModelOptions } from "@/features/prediction/types";
import type { AssistantContext, AssistantIntent, AssistantLanguage } from "./provider";

export interface Vocabulary {
  types: string[];
  regions: string[];
  cities: string[];
  subAreas: string[];
  compounds: string[];
  payments: string[];
}

type VocabularyKey = keyof Vocabulary;

export interface NluEntities {
  type?: string;
  region?: string;
  city?: string;
  subArea?: string;
  compound?: string;
  paymentMethod?: string;
  sizeSqm?: number;
  bedrooms?: number;
  bathrooms?: number;
  amounts: number[];
  bareNumbers: number[];
  flags: Partial<PropertyFlags>;
  compareRegions: string[];
  compareCities: string[];
}

export interface ParsedMessage {
  language: AssistantLanguage;
  normalized: string;
  intent: AssistantIntent;
  entities: NluEntities;
}

type AliasSeed = readonly [string, VocabularyKey, string];

const ALIAS_SEEDS: readonly AliasSeed[] = [
  ["القاهرة", "regions", "Cairo"],
  ["الجيزة", "regions", "Giza"],
  ["الساحل الشمالي", "regions", "North Coast"],
  ["الساحل", "regions", "North Coast"],
  ["الغردقة", "regions", "Red Sea"],
  ["البحر الأحمر", "regions", "Red Sea"],
  ["الإسكندرية", "regions", "Alexandria"],
  ["السويس", "regions", "Suez"],
  ["العين السخنة", "regions", "Suez"],
  ["التجمع", "cities", "New Cairo City"],
  ["التجمع الخامس", "cities", "New Cairo City"],
  ["القاهرة الجديدة", "cities", "New Cairo City"],
  ["الشيخ زايد", "cities", "Sheikh Zayed City"],
  ["أكتوبر", "cities", "6 October City"],
  ["السادس من أكتوبر", "cities", "6 October City"],
  ["العاصمة الإدارية", "cities", "New Capital City"],
  ["الشروق", "cities", "Shorouk City"],
  ["مدينتي", "cities", "Madinaty"],
  ["العلمين", "cities", "Al Alamein"],
  ["سيدي عبد الرحمن", "cities", "Sidi Abdel Rahman"],
  ["شقة", "types", "Apartment"],
  ["فيلا", "types", "Villa"],
  ["شاليه", "types", "Chalet"],
  ["تاون هاوس", "types", "Townhouse"],
  ["توين هاوس", "types", "Twin House"],
  ["دوبلكس", "types", "Duplex"],
  ["بنتهاوس", "types", "Penthouse"],
  ["كاش", "payments", "Cash"],
  ["تقسيط", "payments", "Installments"],
  ["6 october", "cities", "6 October City"],
  ["sixth of october", "cities", "6 October City"],
  ["sheikh zayed", "cities", "Sheikh Zayed City"],
  ["new cairo", "cities", "New Cairo City"],
  ["5th settlement", "cities", "New Cairo City"],
  ["new capital", "cities", "New Capital City"],
  ["shorouk", "cities", "Shorouk City"],
  ["alamein", "cities", "Al Alamein"],
  ["sidi abdel rahman", "cities", "Sidi Abdel Rahman"],
];

const VOCABULARY_KEYS: readonly VocabularyKey[] = [
  "types",
  "payments",
  "cities",
  "regions",
  "subAreas",
  "compounds",
];

const VOCABULARY_PRIORITY: Record<VocabularyKey, number> = {
  types: 6,
  payments: 5,
  cities: 4,
  regions: 3,
  subAreas: 2,
  compounds: 1,
};

const FLAG_PATTERNS: readonly [FlagKey, RegExp][] = [
  ["fully_finished", /تشطيب كامل|كامل التشطيب|fully finished/],
  ["semi_finished", /تشطيب نص|نص التشطيب|semi finished/],
  ["furnished", /مفروش|furnished/],
  ["sea_view", /سي فيو|اطلاله بحر|بحريه|sea view/],
  ["pool", /بول|حمام سباحه|pool/],
  ["garden", /حديقه|garden/],
  ["maid_room", /غرفه خادمه|maid room/],
  ["resale", /اعاده بيع|resale/],
  ["ready_to_move", /جاهز للسكن|ready to move/],
];

export function normalizeArabicText(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) - 0x06F0))
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/\u0640/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function detectLanguage(value: string): AssistantLanguage {
  return /[\u0600-\u06FF]/.test(value) ? "ar" : "en";
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

export function buildVocabulary(options: ModelOptions): Vocabulary {
  const regions = regionOptions(options);
  const cities = unique(regions.flatMap((region) => cityOptions(options, region)));
  const subAreas = unique(regions.flatMap((region) => cityOptions(options, region).flatMap((city) => subAreaOptions(options, region, city))));
  const compounds = unique(regions.flatMap((region) => cityOptions(options, region).flatMap((city) => compoundOptions(options, region, city))));
  return {
    types: [...options.types],
    regions,
    cities,
    subAreas,
    compounds,
    payments: [...options.pay],
  };
}

interface Candidate {
  phrase: string;
  key: VocabularyKey;
  value: string;
  priority: number;
}

function buildCandidates(vocabulary: Vocabulary): Candidate[] {
  const candidates: Candidate[] = [];
  for (const key of VOCABULARY_KEYS) {
    for (const value of vocabulary[key]) {
      const phrase = normalizeArabicText(value);
      if (phrase) candidates.push({ phrase, key, value, priority: VOCABULARY_PRIORITY[key] });
    }
  }
  for (const [alias, key, target] of ALIAS_SEEDS) {
    if (!vocabulary[key].includes(target)) continue;
    const phrase = normalizeArabicText(alias);
    if (phrase) candidates.push({ phrase, key, value: target, priority: VOCABULARY_PRIORITY[key] + 1 });
  }
  return candidates.sort((a, b) => b.phrase.length - a.phrase.length || b.priority - a.priority);
}

function isWordCharacter(character: string | undefined): boolean {
  return Boolean(character && /[\p{L}\p{N}]/u.test(character));
}

function findPhraseIndex(haystack: string, phrase: string): number {
  if (!phrase) return -1;
  let from = 0;
  while (from <= haystack.length - phrase.length) {
    const index = haystack.indexOf(phrase, from);
    if (index < 0) return -1;
    const before = index === 0 ? undefined : haystack[index - 1];
    const after = haystack[index + phrase.length];
    if (!isWordCharacter(before) && !isWordCharacter(after)) return index;
    from = index + 1;
  }
  return -1;
}

interface EntityHit {
  key: VocabularyKey;
  value: string;
  index: number;
  length: number;
  priority: number;
}

function tokenize(value: string): string[] {
  return value.split(/[^a-z0-9\u0600-\u06FF]+/).filter((token) => token.length > 1);
}

function fuzzyCompound(value: string, compounds: readonly string[]): string | undefined {
  const tokens = tokenize(value);
  if (tokens.length === 0) return undefined;
  let best: { value: string; score: number } | null = null;
  for (const compound of compounds) {
    const compoundTokens = tokenize(normalizeArabicText(compound));
    if (compoundTokens.length === 0) continue;
    const overlap = compoundTokens.filter((token) => tokens.includes(token)).length;
    if (overlap < 2) continue;
    const score = overlap / Math.max(tokens.length, compoundTokens.length);
    if (score >= 0.6 && (!best || score > best.score)) best = { value: compound, score };
  }
  return best?.value;
}

function parseAmounts(value: string): number[] {
  const matches: { index: number; length: number; amount: number }[] = [];
  const add = (pattern: RegExp, amount: (match: RegExpExecArray) => number) => {
    for (const match of value.matchAll(pattern)) {
      matches.push({
        index: match.index ?? 0,
        length: match[0].length,
        amount: amount(match),
      });
    }
  };

  add(/(\d+(?:\.\d+)?)\s*(?:million|مليون|m(?![a-z0-9\u0600-\u06FF²]))/g, (match) => Number(match[1]) * 1_000_000);
  add(/مليونين/g, () => 2_000_000);
  add(/مليون(?!ين)/g, () => 1_000_000);
  add(/(\d+(?:\.\d+)?)\s*(?:ألف|الف|k(?![a-z0-9\u0600-\u06FF]))/g, (match) => Number(match[1]) * 1_000);
  add(/ألفين/g, () => 2_000);
  add(/ألف(?!ين)/g, () => 1_000);

  matches.sort((a, b) => a.index - b.index || b.length - a.length);
  const accepted: number[] = [];
  let lastEnd = -1;
  for (const match of matches) {
    if (match.index < lastEnd) continue;
    accepted.push(match.amount);
    lastEnd = match.index + match.length;
  }
  return accepted;
}

function parseNumericEntities(value: string): Pick<NluEntities, "sizeSqm" | "bedrooms" | "bathrooms" | "amounts" | "bareNumbers"> {
  const size = /(\d+(?:\.\d+)?)\s*(?:متر|مترمربع|م²|m²|m2|sqm|sq\.?\s*m\.?)/.exec(value);
  const bedrooms = /(\d+)\s*(?:غرف|غرفه|غرفه نوم|bedrooms?|beds?)/.exec(value);
  const bathrooms = /(\d+)\s*(?:حمامات|حمام(?!\s*سباحه)|bathrooms?|baths?)/.exec(value);
  const bareNumbers = [...value.matchAll(/\b\d+(?:\.\d+)?\b/g)].map((match) => Number(match[0]));
  return {
    sizeSqm: size ? Number(size[1]) : undefined,
    bedrooms: bedrooms ? Number(bedrooms[1]) : undefined,
    bathrooms: bathrooms ? Number(bathrooms[1]) : undefined,
    amounts: parseAmounts(value),
    bareNumbers,
  };
}

function parseFlags(value: string): Partial<PropertyFlags> {
  const flags: Partial<PropertyFlags> = {};
  for (const [flag, pattern] of FLAG_PATTERNS) {
    if (pattern.test(value)) flags[flag] = true;
  }
  return flags;
}

function uniqueInOrder(values: readonly string[]): string[] {
  return [...new Set(values)];
}

export function extractEntities(value: string, options: ModelOptions): NluEntities {
  const vocabulary = buildVocabulary(options);
  const normalized = normalizeArabicText(value);
  const candidates = buildCandidates(vocabulary);
  const hits: EntityHit[] = [];
  for (const candidate of candidates) {
    const index = findPhraseIndex(normalized, candidate.phrase);
    if (index >= 0) {
      hits.push({
        key: candidate.key,
        value: candidate.value,
        index,
        length: candidate.phrase.length,
        priority: candidate.priority,
      });
    }
  }
  hits.sort((a, b) => a.index - b.index || b.length - a.length || b.priority - a.priority);

  const first = (key: VocabularyKey) => hits.find((hit) => hit.key === key)?.value;
  let compound = first("compounds");
  if (!compound) compound = fuzzyCompound(normalized, vocabulary.compounds);
  const city = first("cities") ?? findCompoundLocation(options, compound)?.city;
  const region = first("regions") ?? (city ? findRegionForCity(options, city) : undefined) ?? findCompoundLocation(options, compound)?.region;
  const subArea = first("subAreas") ?? (compound && city && region ? compoundSubArea(options, region, city, compound) ?? undefined : undefined);

  return {
    type: first("types"),
    region,
    city,
    subArea,
    compound,
    paymentMethod: first("payments"),
    ...parseNumericEntities(normalized),
    flags: parseFlags(normalized),
    compareRegions: uniqueInOrder(hits.filter((hit) => hit.key === "regions").map((hit) => hit.value)),
    compareCities: uniqueInOrder(hits.filter((hit) => hit.key === "cities").map((hit) => hit.value)),
  };
}

export function findCompoundLocation(
  options: ModelOptions,
  compound: string | undefined,
): { region?: string; city?: string } {
  if (!compound) return {};
  for (const [region, cities] of Object.entries(options.tree)) {
    for (const [city, cityData] of Object.entries(cities)) {
      if (Object.prototype.hasOwnProperty.call(cityData.comp ?? {}, compound)) return { region, city };
    }
  }
  return {};
}

function isOutOfScope(normalized: string): boolean {
  return (
    /عائد ايجاري|عائد الايجار|rental yield|yield/.test(normalized) ||
    /forecast|will prices go up|prices go up|go up next year|price next year|future price|توقعات|اسعار المستقبل|ما هي توقعات/.test(normalized) ||
    /mortgage|loan|رهن|قرض|تمويل عقاري/.test(normalized) ||
    /legal|tax|قانوني|ضرائب|ضرريبه/.test(normalized) ||
    /listings|اعلانات|عروض عقاريه/.test(normalized)
  );
}

function detectIntent(
  normalized: string,
  entities: NluEntities,
  context: AssistantContext,
): AssistantIntent {
  const hasChanges = Object.keys(entities.flags).length > 0 || entities.sizeSqm !== undefined ||
    entities.bedrooms !== undefined || entities.paymentMethod !== undefined;

  if (isOutOfScope(normalized)) return "out_of_scope";
  if (/help|مساعده|ماذا تقدر|ماذا تستطيع|what can you do|who are you/.test(normalized)) return "help";
  if (/مصدر البيانات|من اين البيانات|data source|where .*data|dataset/.test(normalized)) return "data_source";
  if (/accurate|accuracy|دقه|how (does|the) model|how it works|كيف يعمل|which model|اي نموذج|النموذج/.test(normalized)) return "explain_model";
  if (/what if|ماذا لو|لو كان|ماذا يتغير|ما الذي يتغير|واذا/.test(normalized)) return "what_if";
  if (/compare|مقارنه|قارن|versus|\bvs\b/.test(normalized) || entities.compareCities.length >= 2 || entities.compareRegions.length >= 2) {
    return "compare";
  }
  if (/budget|ميزانيه|ميزانيتي|afford|where can i buy|اكبر مساحه|most sqm/.test(normalized)) return "budget";
  if (/fair|deal|bargain|سعر مناسب|سعر عادل|صفقه|هل .*سعر/.test(normalized)) return "deal_check";
  if (/price|estimate|how much|سعر|كم|تقدير|بكم|قيمة/.test(normalized) || entities.sizeSqm !== undefined) return "estimate";
  if (context.lastInput && hasChanges) return "what_if";
  if (context.pendingSlot && entities.bareNumbers.length > 0) {
    if (context.pendingSlot === "askingPrice") return "deal_check";
    if (context.pendingSlot === "budget") return "budget";
    return "estimate";
  }
  if (
    context.pendingSlot &&
    (entities.type || entities.region || entities.city || entities.subArea || entities.compound ||
      entities.sizeSqm !== undefined || entities.bedrooms !== undefined || entities.bathrooms !== undefined ||
      entities.paymentMethod || entities.amounts.length > 0)
  ) {
    return "estimate";
  }
  return "help";
}

export function parseMessage(
  text: string,
  options: ModelOptions,
  context: AssistantContext = {},
): ParsedMessage {
  const normalized = normalizeArabicText(text);
  const entities = extractEntities(normalized, options);
  return {
    language: detectLanguage(text),
    normalized,
    intent: detectIntent(normalized, entities, context),
    entities,
  };
}
