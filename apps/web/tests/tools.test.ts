import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  budgetFinder,
  compareRegions,
  dealCheck,
  parseBudgetInput,
  whatIf,
} from "@/features/insights/tools";
import { createDefaultPredictionInput, type PredictionInput } from "@/features/prediction/schema";
import { predictPrice } from "@/features/prediction/service";
import type { ModelFile } from "@/features/prediction/types";
import { readJsonFile, stubDataFetch } from "./fixtures";

const model = readJsonFile("model.json") as ModelFile;
const baseInput: PredictionInput = createDefaultPredictionInput(model.OPT);

beforeEach(() => {
  stubDataFetch();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("whatIf", () => {
  it("is deterministic for the same input and changes", async () => {
    const first = await whatIf(baseInput);
    const second = await whatIf(baseInput);
    expect(second).toEqual(first);
  });

  it("reports the real model delta for fully_finished", async () => {
    const rows = await whatIf(baseInput);
    const row = rows.find((item) => item.id === "fully_finished");
    expect(row).toBeDefined();

    const base = await predictPrice(baseInput);
    const changed = await predictPrice({
      ...baseInput,
      flags: { ...baseInput.flags, fully_finished: true },
    });
    const realDelta = changed.price - base.price;

    expect(row?.deltaEgp).toBeCloseTo(realDelta, 6);
    expect(row?.deltaPercent).toBeCloseTo((realDelta / base.price) * 100, 6);
    if (realDelta >= 0) {
      expect(row?.deltaEgp).toBeGreaterThanOrEqual(0);
    } else {
      expect(row?.deltaEgp).toBeLessThan(0);
    }
  });

  it("uses the exact payment labels from model.json", async () => {
    const rows = await whatIf(baseInput);
    expect(rows.some((row) => row.id === "payment-cash" && row.changedInput.paymentMethod === "Cash")).toBe(true);
    expect(
      rows.some((row) => row.id === "payment-installments" && row.changedInput.paymentMethod === "Installments"),
    ).toBe(true);
  });
});

describe("dealCheck", () => {
  it("treats asking price exactly at the 80% range boundaries as within range", async () => {
    const prediction = await predictPrice(baseInput);

    const atLow = await dealCheck(baseInput, prediction.low);
    expect(atLow.verdict).toBe("within the expected range");
    expect(atLow.outsidePercent).toBe(0);
    expect(atLow.ratio).toBeCloseTo(prediction.low / prediction.price, 10);

    const atHigh = await dealCheck(baseInput, prediction.high);
    expect(atHigh.verdict).toBe("within the expected range");
    expect(atHigh.outsidePercent).toBe(0);
    expect(atHigh.ratio).toBeCloseTo(prediction.high / prediction.price, 10);
  });

  it("reports outside percentages below and above the range", async () => {
    const prediction = await predictPrice(baseInput);
    const below = await dealCheck(baseInput, prediction.low * 0.9);
    expect(below.verdict).toBe("below the expected range (possible bargain, or check the listing)");
    expect(below.outsidePercent).toBeCloseTo(10, 6);

    const above = await dealCheck(baseInput, prediction.high * 1.1);
    expect(above.verdict).toBe("above the expected range");
    expect(above.outsidePercent).toBeCloseTo(10, 6);
  });
});

describe("budgetFinder", () => {
  it("computes affordable sqm from segment medians and listing counts", async () => {
    const budget = 1_000_000;
    const result = await budgetFinder(budget);
    expect(result.rows.length).toBeGreaterThan(0);
    expect(result.rows.every((row) => row.listings >= 50)).toBe(true);
    expect(result.rows[0].affordableSqm).toBe(budget / result.rows[0].medianPerSqm);
    expect(result.rows.map((row) => row.affordableSqm)).toEqual(
      [...result.rows.map((row) => row.affordableSqm)].sort((a, b) => b - a),
    );
  });

  it("parses M shorthand", () => {
    expect(parseBudgetInput("1.5m")).toBe(1_500_000);
    expect(parseBudgetInput("2,000,000")).toBe(2_000_000);
    expect(() => parseBudgetInput("0")).toThrow();
  });
});

describe("compareRegions", () => {
  it("computes percent difference from the first region", async () => {
    const result = await compareRegions(["Cairo", "Giza"], "Apartment");
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0].percentDifference).toBe(0);
    const expected = ((result.rows[1].medianPerSqm - result.rows[0].medianPerSqm) / result.rows[0].medianPerSqm) * 100;
    expect(result.rows[1].percentDifference).toBeCloseTo(expected, 10);
    expect(result.rows.every((row) => row.listings > 0)).toBe(true);
  });

  it("requires two or three distinct regions", async () => {
    await expect(compareRegions(["Cairo"])).rejects.toThrow("Pick 2 or 3 distinct regions.");
  });
});
