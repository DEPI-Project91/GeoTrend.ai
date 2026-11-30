import {
  DEFAULT_WHAT_IF_CHANGES,
  STANDARD_DISCLAIMER,
  budgetFinder,
  compareRegions,
  dealCheck,
  whatIf,
  type WhatIfChange,
  type WhatIfRow,
} from "@/features/insights/tools";
import {
  createDefaultPredictionInput,
  findRegionForCity,
  subAreaOptions,
  validatePredictionInput,
  type FlagKey,
  type PredictionInput,
} from "@/features/prediction/schema";
import { formatDate, formatEgp, formatInteger, formatPercent } from "@/features/prediction/format";
import { getModelMetrics, getModelOptions, getSegments, predictPrice } from "@/features/prediction/service";
import { findCompoundLocation, parseMessage, type NluEntities, type ParsedMessage } from "./nlu";
import type {
  AssistantContext,
  AssistantIntent,
  AssistantMessage,
  AssistantLanguage,
  AssistantProvider,
  AssistantReply,
  AssistantSlot,
  AssistantSource,
} from "./provider";

const DISCLAIMERS: Record<AssistantLanguage, string> = {
  ar: "تقدير إحصائي من أسعار العرض وليس تقييماً عقارياً",
  en: STANDARD_DISCLAIMER,
};

const FLAG_LABELS_AR: Record<FlagKey, string> = {
  maid_room: "غرفة خادمة",
  fully_finished: "تشطيب كامل",
  semi_finished: "تشطيب نص",
  furnished: "مفروش",
  sea_view: "إطلالة بحر",
  garden: "حديقة",
  pool: "بول",
  resale: "إعادة بيع",
  ready_to_move: "جاهز للسكن",
};

const SLOT_QUESTIONS: Record<AssistantLanguage, Record<AssistantSlot, string>> = {
  ar: {
    type: "ما نوع العقار؟",
    region: "أي منطقة؟",
    city: "في أي مدينة؟",
    subArea: "أي منطقة فرعية؟",
    compound: "أي كمبوند؟",
    sizeSqm: "ما المساحة بالأمتار المربعة؟",
    bedrooms: "كم عدد غرف النوم؟",
    bathrooms: "كم عدد الحمامات؟",
    paymentMethod: "نظام الدفع كاش أم تقسيط؟",
    askingPrice: "ما سعر العرض الذي تريد مقارنته؟",
    budget: "ما الميزانية؟",
    regions: "أي منطقتين تريد مقارنتهما؟",
  },
  en: {
    type: "Which property type should I use?",
    region: "Which region should I use?",
    city: "Which city should I use?",
    subArea: "Which sub-area should I use?",
    compound: "Which compound should I use?",
    sizeSqm: "What size should I use in square metres?",
    bedrooms: "How many bedrooms should I use?",
    bathrooms: "How many bathrooms should I use?",
    paymentMethod: "Which payment method should I use: Cash or Installments?",
    askingPrice: "What asking price should I compare?",
    budget: "What budget should I use?",
    regions: "Which two regions should I compare?",
  },
};

function intentSource(intent: AssistantIntent): AssistantSource {
  return { tool: "assistant-intent", inputs: { intent }, note: "Detected request intent" };
}

function source(tool: string, inputs: Record<string, unknown>, note: string): AssistantSource {
  return { tool, inputs, note };
}

function finalReply(
  text: string,
  language: AssistantLanguage,
  sources: AssistantSource[],
  chips?: string[],
): AssistantReply {
  return {
    text: `${text}\n${DISCLAIMERS[language]}`,
    sources: [...sources, intentSource("estimate")],
    ...(chips ? { chips } : {}),
  };
}

function withIntent(reply: AssistantReply, intent: AssistantIntent): AssistantReply {
  return {
    ...reply,
    sources: [...reply.sources.filter((item) => item.tool !== "assistant-intent"), intentSource(intent)],
  };
}

function coveragePercent(coverage: number): string {
  return formatPercent(coverage * 100);
}

function hasPropertyDetail(parsed: ParsedMessage): boolean {
  const { type, region, city, compound, sizeSqm, bedrooms, bathrooms, flags, paymentMethod } = parsed.entities;
  return Boolean(
    type || region || city || compound || sizeSqm !== undefined || bedrooms !== undefined ||
      bathrooms !== undefined || paymentMethod || Object.keys(flags).length > 0,
  );
}

function buildInput(
  base: PredictionInput,
  entities: NluEntities,
  options: Awaited<ReturnType<typeof getModelOptions>>,
  context: AssistantContext,
): PredictionInput {
  const input: PredictionInput = { ...base, flags: { ...base.flags } };
  if (entities.type) input.type = entities.type;
  if (entities.paymentMethod) input.paymentMethod = entities.paymentMethod;
  if (entities.compound) {
    input.compound = entities.compound;
    const location = findCompoundLocation(options, entities.compound);
    if (location.region) input.region = location.region;
    if (location.city) input.city = location.city;
  }
  if (entities.city) {
    input.city = entities.city;
    input.region = findRegionForCity(options, entities.city) ?? input.region;
  } else if (entities.region && !findRegionForCity(options, input.city)) {
    input.region = entities.region;
    input.city = Object.keys(options.tree[entities.region] ?? {})[0] ?? input.city;
  }
  if (entities.region) input.region = entities.region;
  if (entities.subArea) input.subArea = entities.subArea;
  if (input.city && input.region && !subAreaOptions(options, input.region, input.city).includes(input.subArea)) {
    input.subArea = subAreaOptions(options, input.region, input.city)[0] ?? "";
  }
  const bareNumber = entities.bareNumbers[0];
  if (entities.sizeSqm !== undefined) input.sizeSqm = entities.sizeSqm;
  else if (context.pendingSlot === "sizeSqm" && bareNumber !== undefined) input.sizeSqm = bareNumber;
  if (entities.bedrooms !== undefined) input.bedrooms = entities.bedrooms;
  else if (context.pendingSlot === "bedrooms" && bareNumber !== undefined) input.bedrooms = bareNumber;
  if (entities.bathrooms !== undefined) input.bathrooms = entities.bathrooms;
  else if (context.pendingSlot === "bathrooms" && bareNumber !== undefined) input.bathrooms = bareNumber;
  Object.assign(input.flags, entities.flags);
  return input;
}

function slotForErrorMessage(message: string): AssistantSlot | null {
  if (message.startsWith("Select a type")) return "type";
  if (message.startsWith("Select a region")) return "region";
  if (message.startsWith("Select a city")) return "city";
  if (message.startsWith("Select a sub area")) return "subArea";
  if (message.startsWith("Select a payment")) return "paymentMethod";
  if (message.startsWith("Size must")) return "sizeSqm";
  if (message.startsWith("Bedrooms")) return "bedrooms";
  if (message.startsWith("Bathrooms")) return "bathrooms";
  return null;
}

function firstMissingSlot(input: PredictionInput, hasDetail: boolean): AssistantSlot | null {
  if (!hasDetail) return "type";
  const errors = validatePredictionInput(input);
  for (const error of errors) {
    const slot = slotForErrorMessage(error);
    if (slot) return slot;
  }
  return null;
}

function slotChips(slot: AssistantSlot, language: AssistantLanguage, options: Awaited<ReturnType<typeof getModelOptions>>, input: PredictionInput): string[] {
  const prompt = language === "ar" ? "سأكتب القيمة" : "I'll type the value";
  switch (slot) {
    case "type":
      return options.types.slice(0, 4);
    case "city":
      return [...new Set(Object.values(options.tree).flatMap((cities) => Object.keys(cities)))].slice(0, 4);
    case "region":
      return Object.keys(options.tree).slice(0, 4);
    case "subArea":
      return subAreaOptions(options, input.region, input.city).slice(0, 4);
    case "paymentMethod":
      return [...options.pay];
    case "compound":
      return Object.keys(options.tree[input.region]?.[input.city]?.comp ?? {}).slice(0, 4);
    case "sizeSqm":
    case "bedrooms":
    case "bathrooms":
    case "askingPrice":
    case "budget":
      return [prompt];
    case "regions":
      return Object.keys(options.tree).slice(0, 4);
  }
}

function askSlot(
  slot: AssistantSlot,
  language: AssistantLanguage,
  options: Awaited<ReturnType<typeof getModelOptions>>,
  input: PredictionInput,
  intent: AssistantIntent,
): AssistantReply {
  return {
    text: `${SLOT_QUESTIONS[language][slot]}\n${DISCLAIMERS[language]}`,
    sources: [source("slot-filling", { slot }, "One detail is needed"), intentSource(intent)],
    chips: slotChips(slot, language, options, input),
  };
}

function whatIfLabel(row: WhatIfRow, language: AssistantLanguage): string {
  if (language === "en") return row.label;
  if (row.id in FLAG_LABELS_AR) return FLAG_LABELS_AR[row.id as FlagKey];
  if (row.id === "size-minus-20") return "مساحة أقل";
  if (row.id === "size-plus-20") return "مساحة أكبر";
  if (row.id === "bedroom-plus-one") return "غرفة إضافية";
  if (row.id === "payment-cash") return "الدفع كاش";
  if (row.id === "payment-installments") return "الدفع تقسيط";
  return row.label;
}

function buildWhatIfChanges(entities: NluEntities, language: AssistantLanguage): WhatIfChange[] {
  if (entities.sizeSqm !== undefined) {
    return [{
      id: "size-exact",
      label: language === "ar" ? "المساحة المذكورة" : "Requested size",
      apply: (input) => ({ ...input, sizeSqm: entities.sizeSqm ?? input.sizeSqm }),
    }];
  }
  if (entities.bedrooms !== undefined) {
    return [{
      id: "bedrooms-exact",
      label: language === "ar" ? "عدد الغرف المذكور" : "Requested bedrooms",
      apply: (input) => ({ ...input, bedrooms: entities.bedrooms ?? input.bedrooms }),
    }];
  }
  if (entities.paymentMethod) {
    return [{
      id: "payment-exact",
      label: language === "ar" ? "نظام الدفع المذكور" : "Requested payment",
      apply: (input) => ({ ...input, paymentMethod: entities.paymentMethod ?? input.paymentMethod }),
    }];
  }
  const selected = DEFAULT_WHAT_IF_CHANGES.filter(
    (change) =>
      change.id in entities.flags ||
      (change.id === "payment-cash" && entities.paymentMethod === "Cash") ||
      (change.id === "payment-installments" && entities.paymentMethod === "Installments"),
  );
  return selected.length > 0 ? selected : [...DEFAULT_WHAT_IF_CHANGES];
}

function budgetLine(row: Awaited<ReturnType<typeof budgetFinder>>["rows"][number], language: AssistantLanguage): string {
  const median = formatEgp(row.medianPerSqm);
  const listings = formatInteger(row.listings);
  const area = `${formatInteger(Math.round(row.affordableSqm))} m²`;
  if (language === "ar") return `${row.region} · ${row.type}: ${area}، وسيط ${median}، عينة ${listings} إعلان`;
  return `${row.region} · ${row.type}: ${area}, median ${median}, sample ${listings} listings`;
}

function compareLine(row: Awaited<ReturnType<typeof compareRegions>>["rows"][number], language: AssistantLanguage): string {
  const median = formatEgp(row.medianPerSqm);
  const listings = formatInteger(row.listings);
  const percent = formatPercent(row.percentDifference);
  if (language === "ar") return `${row.region}: وسيط ${median}/م²، فرق ${percent}، عينة ${listings} إعلان`;
  return `${row.region}: median ${median}/m², difference ${percent}, sample ${listings} listings`;
}

export class LocalProvider implements AssistantProvider {
  readonly kind = "local" as const;

  async reply(messages: readonly AssistantMessage[], context: AssistantContext): Promise<AssistantReply> {
    const userMessage = [...messages].reverse().find((message) => message.role === "user");
    if (!userMessage) {
      return {
        text: context.language === "ar" ? "اكتب سؤالك عن الأسعار أو الاستثمار." : "Ask me about prices or investment.",
        sources: [],
      };
    }

    const options = context.options ?? await getModelOptions();
    const parsed = parseMessage(userMessage.text, options, context);
    const language = parsed.language;
    const baseInput = context.lastInput ?? createDefaultPredictionInput(options);
    const input = buildInput(baseInput, parsed.entities, options, context);
    const metrics = await getModelMetrics();
    const coverage = coveragePercent(metrics.prediction_interval.coverage);

    switch (parsed.intent) {
      case "estimate": {
        const hasDetail = Boolean(context.lastInput) || hasPropertyDetail(parsed);
        const missing = firstMissingSlot(input, hasDetail);
        if (missing) return askSlot(missing, language, options, input, parsed.intent);
        const result = await predictPrice(input);
        const medianNote = result.medianPerSqmForSegment === null ? "" : `; median=${formatEgp(result.medianPerSqmForSegment)}`;
        const note = `price=${formatEgp(result.price)}; range=${coverage} ${formatEgp(result.low)}–${formatEgp(result.high)}; sample=${formatInteger(result.segmentListings)}${medianNote}`;
        const sources = [
          source("predictPrice", { input }, note),
          source("getModelMetrics", {}, `coverage=${coverage}`),
        ];
        const text = language === "ar"
          ? `يقدّر النموذج ${formatEgp(result.price)}، بنطاق ${coverage} من ${formatEgp(result.low)} إلى ${formatEgp(result.high)}. العينة ${formatInteger(result.segmentListings)} إعلاناً مشابهاً.`
          : `The model estimates ${formatEgp(result.price)}, with a ${coverage} range from ${formatEgp(result.low)} to ${formatEgp(result.high)}. The sample is ${formatInteger(result.segmentListings)} comparable listings.`;
        return withIntent(finalReply(text, language, sources), parsed.intent);
      }

      case "what_if": {
        if (!context.lastInput && !hasPropertyDetail(parsed)) return askSlot("type", language, options, input, parsed.intent);
        const missing = firstMissingSlot(input, Boolean(context.lastInput) || hasPropertyDetail(parsed));
        if (missing) return askSlot(missing, language, options, input, parsed.intent);
        const changes = buildWhatIfChanges(parsed.entities, language);
        const [rows, base] = await Promise.all([whatIf(input, changes), predictPrice(input)]);
        const range = `${coverage} ${formatEgp(base.low)}–${formatEgp(base.high)}`;
        const lines = rows.map((row) => {
          const label = whatIfLabel(row, language);
          const delta = `${row.deltaEgp >= 0 ? "+" : "−"}${formatEgp(Math.abs(row.deltaEgp))} (${formatPercent(Math.abs(row.deltaPercent))})`;
          return `${label}: ${formatEgp(row.price)} · ${delta} · ${formatInteger(row.sampleSize)} listings`;
        });
        const note = `base=${formatEgp(base.price)}; range=${range}; ${rows.map((row) => `${row.id}=${formatEgp(row.price)}/${formatEgp(Math.abs(row.deltaEgp))}/${formatPercent(Math.abs(row.deltaPercent))}/${formatInteger(row.sampleSize)}`).join("; ")}`;
        const sources = [
          source("whatIf", { input, changes: changes.map((change) => change.id) }, note),
          source("predictPrice", { input }, `base=${formatEgp(base.price)}; range=${range}`),
          source("getModelMetrics", {}, `coverage=${coverage}`),
        ];
        const text = language === "ar"
          ? `السعر الأساسي ${formatEgp(base.price)}، ونطاقه ${range}. تغيّر النتائج كما يلي:\n${lines.join("\n")}`
          : `The base estimate is ${formatEgp(base.price)}, with a ${range} range.\n${lines.join("\n")}`;
        return withIntent(finalReply(text, language, sources), parsed.intent);
      }

      case "deal_check": {
        const amount = parsed.entities.amounts[0] ?? (context.pendingSlot === "askingPrice" ? parsed.entities.bareNumbers[0] : undefined);
        if (amount === undefined) return askSlot("askingPrice", language, options, input, parsed.intent);
        const hasDetail = Boolean(context.lastInput) || hasPropertyDetail(parsed);
        const missing = firstMissingSlot(input, hasDetail);
        if (missing) return askSlot(missing, language, options, input, parsed.intent);
        const result = await dealCheck(input, amount);
        const note = `asking=${formatEgp(amount)}; estimate=${formatEgp(result.prediction.price)}; range=${coverage} ${formatEgp(result.prediction.low)}–${formatEgp(result.prediction.high)}; sample=${formatInteger(result.sampleSize)}`;
        const sources = [
          source("dealCheck", { input, askingPrice: amount }, note),
          source("getModelMetrics", {}, `coverage=${coverage}`),
        ];
        const text = language === "ar"
          ? `سعر العرض ${result.verdict} مقارنة بتقدير ${formatEgp(result.prediction.price)}، بنطاق ${coverage} من ${formatEgp(result.prediction.low)} إلى ${formatEgp(result.prediction.high)}. العينة ${formatInteger(result.sampleSize)} إعلاناً.`
          : `The asking price is ${result.verdict} against an estimate of ${formatEgp(result.prediction.price)}, with a ${coverage} range from ${formatEgp(result.prediction.low)} to ${formatEgp(result.prediction.high)}. The sample is ${formatInteger(result.sampleSize)} listings.`;
        return withIntent(finalReply(text, language, sources), parsed.intent);
      }

      case "budget": {
        const budget = parsed.entities.amounts[0] ?? (context.pendingSlot === "budget" ? parsed.entities.bareNumbers[0] : undefined);
        if (budget === undefined) return askSlot("budget", language, options, input, parsed.intent);
        const result = await budgetFinder(budget, { type: parsed.entities.type });
        const topRows = result.rows.slice(0, 3);
        const note = `${result.note} ${topRows.map((row) => `${row.region}|${row.type}=${formatInteger(Math.round(row.affordableSqm))}m²/${formatEgp(row.medianPerSqm)}/${formatInteger(row.listings)}`).join("; ")}`;
        const sources = [source("budgetFinder", { budget, type: parsed.entities.type ?? null }, note)];
        if (result.rows.length === 0) {
          const text = language === "ar"
            ? "لا توجد قطاعات بعينة كافية لهذه الميزانية."
            : "No segments have enough comparable listings for that budget.";
          return withIntent(finalReply(text, language, sources), parsed.intent);
        }
        const text = language === "ar"
          ? `أكبر مساحة متاحة بحسب وسيط أسعار العرض:\n${topRows.map((row) => budgetLine(row, "ar")).join("\n")}`
          : `The largest areas indicated by median asking prices:\n${topRows.map((row) => budgetLine(row, "en")).join("\n")}`;
        return withIntent(finalReply(text, language, sources), parsed.intent);
      }

      case "compare": {
        const requested = [...new Set([...parsed.entities.compareCities, ...parsed.entities.compareRegions])];
        if (requested.length < 2) return askSlot("regions", language, options, input, parsed.intent);
        const regions = [...new Set(requested.map((name) => findRegionForCity(options, name) ?? name))];
        if (regions.length < 2) {
          const names = requested.join(language === "ar" ? " و" : " and ");
          const note = `scope=region-level; region=${regions[0]}; requested=${requested.join("|")}`;
          const sources = [source("getModelOptions", { regions, requested }, note)];
          const text = language === "ar"
            ? `البيانات متاحة على مستوى المناطق، و${names} كلاهما في ${regions[0]}. لا أستطيع مقارنتهما كمدينتين من البيانات المتاحة. قارن منطقتين مثل القاهرة والجيزة.`
            : `Price data is available by region, and ${names} are both in ${regions[0]}. I can't compare them as separate cities from the available data. Try comparing two regions such as Cairo and Giza.`;
          return withIntent(finalReply(text, language, sources, language === "ar"
            ? ["قارن بين القاهرة والجيزة", "قارن بين القاهرة والإسكندرية"]
            : ["Compare Cairo and Giza", "Compare Cairo and Alexandria"]), parsed.intent);
        }
        const selected = regions.slice(0, 3);
        const result = await compareRegions(selected, parsed.entities.type);
        const note = `${result.note} ${result.rows.map((row) => `${row.region}=${formatEgp(row.medianPerSqm)}/${formatPercent(row.percentDifference)}/${formatInteger(row.listings)}`).join("; ")}`;
        const sources = [source("compareRegions", { regions: selected, type: parsed.entities.type ?? null }, note)];
        const text = language === "ar"
          ? `مقارنة وسيط أسعار العرض:\n${result.rows.map((row) => compareLine(row, "ar")).join("\n")}`
          : `Median asking prices by region:\n${result.rows.map((row) => compareLine(row, "en")).join("\n")}`;
        return withIntent(finalReply(text, language, sources), parsed.intent);
      }

      case "explain_model": {
        const primary = metrics.models.find((model) => model.model === metrics.primary_model) ?? metrics.models[0];
        const error = formatPercent(primary.median_error_pct);
        const date = formatDate(metrics.dataset.collection_date);
        const note = `model=${metrics.primary_model}; median_error=${error}; coverage=${coverage}; date=${date}; price_type=${metrics.dataset.price_type}`;
        const sources = [source("getModelMetrics", {}, note)];
        const text = language === "ar"
          ? `يستخدم التطبيق نموذج ${metrics.primary_model} محلياً في المتصفح. خطأ الوسيط في اختبار منفصل ${error}، ونطاق العرض هو فترة ${coverage}. البيانات ${metrics.dataset.price_type}، جمعت في ${date}.`
          : `The app runs ${metrics.primary_model} locally in the browser. Its test-set median error is ${error}, and the displayed range is a ${coverage} interval. The data are ${metrics.dataset.price_type}, collected ${date}.`;
        return withIntent(finalReply(text, language, sources), parsed.intent);
      }

      case "data_source": {
        const segments = await getSegments();
        const date = formatDate(metrics.dataset.collection_date);
        const note = `source=${metrics.dataset.source}; date=${date}; clean_rows=${formatInteger(metrics.dataset.clean_rows)}; segments=${formatInteger(segments.segments.length)}; price_type=${metrics.dataset.price_type}`;
        const sources = [
          source("getModelMetrics", {}, note),
          source("getSegments", {}, `segments=${formatInteger(segments.segments.length)}; unit=${segments.unit}`),
        ];
        const text = language === "ar"
          ? `المصدر ${metrics.dataset.source}. لقطة ${date}. يستخدم التطبيق ${formatInteger(metrics.dataset.clean_rows)} إعلاناً نظيفاً و${formatInteger(segments.segments.length)} قطاع سعري. الأسعار ${metrics.dataset.price_type}.`
          : `Source: ${metrics.dataset.source}. Snapshot: ${date}. The app uses ${formatInteger(metrics.dataset.clean_rows)} cleaned listings and ${formatInteger(segments.segments.length)} price segments. Prices are ${metrics.dataset.price_type}.`;
        return withIntent(finalReply(text, language, sources), parsed.intent);
      }

      case "out_of_scope": {
        const text = language === "ar"
          ? "هذا غير متاح في التطبيق: العائد الإيجاري، توقعات الأسعار، الرهن أو القروض، النصائح القانونية أو الضريبية، وقوائم العروض. أستطيع تقدير الأسعار من بيانات العرض، فحص سعر عرض، مقارنة المناطق، أو البحث حسب الميزانية."
          : "That is not available here: rental yield, future price forecasts, mortgage or loan advice, legal or tax advice, and listings. I can estimate prices from asking-price data, check an asking price, compare regions, or search by budget.";
        return {
          text: `${text}\n${DISCLAIMERS[language]}`,
          sources: [intentSource(parsed.intent)],
          chips: language === "ar"
          ? ["كم سعر شقة في التجمع؟", "قارن بين القاهرة والجيزة"]
          : ["Estimate a price", "Compare Cairo and Giza"],
        };
      }

      case "help":
      default: {
        const text = language === "ar"
          ? "أستطيع تقدير سعر عقار، فحص ما إذا كان سعر العرض ضمن نطاق النموذج، مقارنة المناطق، إيجاد أكبر مساحة ضمن ميزانية، وشرح النموذج ومصدر البيانات."
          : "I can estimate a property price, check an asking price against the model range, compare regions, find the largest area for a budget, and explain the model and data source.";
        return {
          text: `${text}\n${DISCLAIMERS[language]}`,
          sources: [intentSource(parsed.intent)],
          chips: language === "ar"
            ? ["كم سعر شقة في التجمع؟", "ميزانيتي 5 مليون", "ما هو مصدر البيانات؟"]
            : ["Estimate a price", "Compare two regions", "How accurate is the model?"],
        };
      }
    }
  }
}
