import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readActivityLog } from "@/features/activity/log";
import { assistantLabel, type AssistantIntent, type AssistantReply } from "@/features/assistant/provider";
import { buildVocabulary, normalizeArabicText, parseMessage } from "@/features/assistant/nlu";
import { LocalProvider } from "@/features/assistant/localProvider";
import { RemoteProvider } from "@/features/assistant/remoteProvider";
import { AssistantPage } from "@/features/prediction/pages/AssistantPage";
import { createDefaultPredictionInput } from "@/features/prediction/schema";
import { predictPrice } from "@/features/prediction/service";
import type { ModelFile } from "@/features/prediction/types";
import { readJsonFile, stubDataFetch } from "./fixtures";

const model = readJsonFile("model.json") as ModelFile;
const options = model.OPT;
const provider = new LocalProvider();
const arabicDisclaimer = "تقدير إحصائي من أسعار العرض وليس تقييماً عقارياً";
const englishDisclaimer = "Statistical estimate from asking prices, not a valuation";

interface UtteranceCase {
  utterance: string;
  intent: AssistantIntent;
  language: "ar" | "en";
}

const utteranceCases: readonly UtteranceCase[] = [
  { utterance: "كم سعر شقة 150 متر في التجمع؟", intent: "estimate", language: "ar" },
  { utterance: "What is the price of a 150 sqm apartment in New Cairo?", intent: "estimate", language: "en" },
  { utterance: "ما الذي يتغير إذا كانت الوحدة تشطيب كامل؟", intent: "what_if", language: "ar" },
  { utterance: "what if fully finished?", intent: "what_if", language: "en" },
  { utterance: "I have 5M EGP, where can I buy the most sqm?", intent: "budget", language: "en" },
  { utterance: "ميزانيتي 800 ألف، فين أقدر أشتري أكبر مساحة؟", intent: "budget", language: "ar" },
  { utterance: "Compare Sheikh Zayed and 6 October", intent: "compare", language: "en" },
  { utterance: "Compare Cairo and Giza", intent: "compare", language: "en" },
  { utterance: "قارن بين الشيخ زايد وأكتوبر", intent: "compare", language: "ar" },
  { utterance: "Is 6M a fair price for a 150 sqm apartment in New Cairo?", intent: "deal_check", language: "en" },
  { utterance: "هل ٥ مليون سعر مناسب لشقة 150 متر في التجمع؟", intent: "deal_check", language: "ar" },
  { utterance: "How accurate is the model?", intent: "explain_model", language: "en" },
  { utterance: "ما هو مصدر البيانات؟", intent: "data_source", language: "ar" },
  { utterance: "What can you do?", intent: "help", language: "en" },
  { utterance: "ما العائد الإيجاري؟", intent: "out_of_scope", language: "ar" },
  { utterance: "will prices go up next year?", intent: "out_of_scope", language: "en" },
  { utterance: "كم سعر فيلا ٢٠٠ متر في مدينتي؟", intent: "estimate", language: "ar" },
];

function intentOf(reply: AssistantReply): AssistantIntent | null {
  const source = reply.sources.find((item) => item.tool === "assistant-intent");
  return typeof source?.inputs.intent === "string" ? (source.inputs.intent as AssistantIntent) : null;
}

function numericTokens(value: string): number[] {
  return (value.match(/\d+(?:[.,]\d+)?/g) ?? []).map((token) => Number(token.replace(/,/g, "")));
}

function expectGrounded(reply: AssistantReply): void {
  const allowed = new Set(numericTokens(JSON.stringify(reply.sources)));
  for (const token of numericTokens(reply.text)) {
    expect(allowed.has(token), `Ungrounded number ${token} in "${reply.text}"`).toBe(true);
  }
}

beforeEach(() => {
  stubDataFetch();
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("assistant utterances", () => {
  it.each(utteranceCases)("handles $utterance as $intent", async ({ utterance, intent, language }) => {
    const reply = await provider.reply([{ role: "user", text: utterance }], { options });
    expect(intentOf(reply)).toBe(intent);
    expect(reply.text).toContain(language === "ar" ? arabicDisclaimer : englishDisclaimer);
    expectGrounded(reply);
  });

  it("explains limits for unavailable questions", async () => {
    const Arabic = await provider.reply([{ role: "user", text: "ما العائد الإيجاري؟" }], { options });
    const English = await provider.reply([{ role: "user", text: "will prices go up next year?" }], { options });
    expect(Arabic.text).toContain("غير متاح");
    expect(English.text).toContain("not available");
    expect(intentOf(Arabic)).toBe("out_of_scope");
    expect(intentOf(English)).toBe("out_of_scope");
    expectGrounded(Arabic);
    expectGrounded(English);
  });
});

describe("assistant normalization and entities", () => {
  it("normalizes Arabic-Indic digits, diacritics, tatweel, alef variants and ta marbuta", () => {
    expect(normalizeArabicText("١٥٠ مـترٍ مُفروشة")).toBe("150 متر مفروشه");
  });

  it("parses size, Arabic digits and alias vocabulary", () => {
    const parsed = parseMessage("كم سعر شقه ١٥٠ متر في التجمع؟", options);
    expect(parsed.entities.sizeSqm).toBe(150);
    expect(parsed.entities.type).toBe("Apartment");
    expect(parsed.entities.city).toBe("New Cairo City");
    expect(parsed.entities.region).toBe("Cairo");
  });

  it.each([
    ["ميزانيتي ٥ مليون", 5_000_000],
    ["800 ألف جنيه", 800_000],
    ["مليونين", 2_000_000],
    ["2.5 million EGP", 2_500_000],
    ["5M", 5_000_000],
  ])("parses amount from %s", (utterance, expected) => {
    expect(parseMessage(utterance, options).entities.amounts[0]).toBe(expected);
  });

  it("does not apply aliases that are absent from the model vocabulary", () => {
    const limited = { ...options, types: options.types.filter((type) => type !== "Apartment") };
    expect(buildVocabulary(limited).types).not.toContain("Apartment");
    expect(parseMessage("شقة", limited).entities.type).toBeUndefined();
  });

  it("matches compound names by token overlap", () => {
    const custom: typeof options = {
      ...options,
      tree: {
        Cairo: {
          "New Cairo City": {
            sub: ["Unspecified"],
            comp: { "Sun Rise Residence": "Unspecified" },
          },
        },
      },
      regions: ["Cairo"],
    };
    expect(parseMessage("sun rise residence", custom).entities.compound).toBe("Sun Rise Residence");
  });
});

describe("assistant slots and follow-ups", () => {
  it("asks for one missing field at a time with chips", async () => {
    const first = await provider.reply([{ role: "user", text: "What is the price?" }], { options });
    expect(first.text).toContain("Which property type");
    expect(first.chips?.length).toBeGreaterThan(0);

    const second = await provider.reply(
      [
        { role: "user", text: "What is the price?" },
        { role: "assistant", text: first.text },
        { role: "user", text: "apartment" },
      ],
      { options, pendingSlot: "type" },
    );
    expect(intentOf(second)).toBe("estimate");
    expect(second.text).not.toContain("Which property type");
    expectGrounded(second);
  });

  it("uses the last property for a follow-up what-if", async () => {
    const base = await predictPrice(createDefaultPredictionInput(options));
    const reply = await provider.reply([{ role: "user", text: "وماذا لو كان فيه بول؟" }], {
      options,
      lastInput: base.input,
      lastResult: base,
      pendingSlot: null,
    });
    expect(intentOf(reply)).toBe("what_if");
    const source = reply.sources.find((item) => item.tool === "whatIf");
    expect(source?.inputs.changes).toEqual(["pool"]);
    expectGrounded(reply);
  });
});

describe("assistant provider and UI", () => {
  it("falls back to the local provider when the remote stub fails", async () => {
    const fallbackReply: AssistantReply = {
      text: "fallback answer",
      sources: [{ tool: "local", inputs: {}, note: "local" }],
    };
    const fallback = {
      reply: vi.fn(async () => fallbackReply),
    } as unknown as LocalProvider;
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 500 })));

    const remote = new RemoteProvider("https://assistant.example.test", fallback);
    const reply = await remote.reply([{ role: "user", text: "hello" }], { options });
    expect(reply.text).toBe("fallback answer");
    expect(reply.sources[0].inputs.provider).toBe("local-fallback");
    expect(assistantLabel(remote, reply)).toBe("Rule-based assistant (runs in your browser)");
  });

  it("renders a bilingual chat with auto-direction bubbles and logs intent only", async () => {
    render(<AssistantPage />);
    expect(screen.getByText(/Rule-based assistant \(runs in your browser\)/)).toBeInTheDocument();
    expect(document.querySelector('[role="log"] [dir="auto"]')).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "ما العائد الإيجاري؟" }));
    await waitFor(() => expect(readActivityLog()[0]?.detail).toBe("out_of_scope"));
    expect(readActivityLog()[0]?.detail).not.toContain("ما العائد الإيجاري");
  });
});
