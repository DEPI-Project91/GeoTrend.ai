import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  emptyFlags,
  createDefaultPredictionInput,
  type FlagKey,
  type PredictionInput,
} from "@/features/prediction/schema";
import { predictPrice } from "@/features/prediction/service";
import type { ModelBinaryKey, ModelFile, ModelRow, ModelTree } from "@/features/prediction/types";
import { assertGuard, isArrayOf, isNumber, isRecord, readJsonFile, stubDataFetch } from "./fixtures";

const MODEL_FLAG_KEYS: ModelBinaryKey[] = [
  "is_studio",
  "maid_room",
  "fully_finished",
  "semi_finished",
  "furnished",
  "sea_view",
  "garden",
  "pool",
  "resale",
  "ready_to_move",
];

function isTree(value: unknown): value is ModelTree {
  if (!isRecord(value)) return false;
  return (
    isArrayOf(value.f, isNumber) &&
    isArrayOf(value.t, isNumber) &&
    isArrayOf(value.l, isNumber) &&
    isArrayOf(value.r, isNumber) &&
    isArrayOf(value.v, isNumber)
  );
}

function isModelFile(value: unknown): value is ModelFile {
  if (!isRecord(value)) return false;
  if (!isRecord(value.ME) || !isRecord(value.REF) || !isRecord(value.OPT)) return false;
  if (!isNumber(value.ME.base) || !isNumber(value.ME.n_out)) return false;
  if (!isArrayOf(value.ME.trees, isTree)) return false;
  return isArrayOf(value.REF.rows, (row) => isRecord(row)) && isArrayOf(value.REF.pred, isNumber);
}

function rowToInput(row: ModelRow): PredictionInput {
  const flags = emptyFlags();
  for (const key of MODEL_FLAG_KEYS) {
    if (key === "is_studio") continue;
    flags[key as FlagKey] = Boolean(row[key]);
  }

  return {
    type: row.type,
    region: row.region,
    city: row.city,
    subArea: row.sub_area,
    compound: row.compound,
    sizeSqm: Math.exp(row.log_size),
    bedrooms: row.bedrooms_n,
    bathrooms: row.bathrooms_n,
    paymentMethod: row.payment_method,
    flags,
  };
}

beforeEach(() => {
  stubDataFetch();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("predictPrice with the trained gradient-boosting model", () => {
  it("matches all 40 reference predictions within 0.01%", async () => {
    const model = assertGuard("model.json", readJsonFile("model.json"), isModelFile);
    expect(model.REF.rows).toHaveLength(40);
    expect(model.REF.pred).toHaveLength(40);

    let worstRelativeError = 0;
    for (const [index, row] of model.REF.rows.entries()) {
      const result = await predictPrice(rowToInput(row));
      const relativeError = Math.abs(result.price - model.REF.pred[index]) / model.REF.pred[index];
      worstRelativeError = Math.max(worstRelativeError, relativeError);
    }

    expect(worstRelativeError, `worst relative error across 40 rows: ${worstRelativeError}`).toBeLessThan(0.0001);
  });

  it("returns a higher price for a larger size with the same inputs", async () => {
    const model = assertGuard("model.json", readJsonFile("model.json"), isModelFile);
    const base = createDefaultPredictionInput(model.OPT);
    const smaller = await predictPrice({ ...base, sizeSqm: 100 });
    const larger = await predictPrice({ ...base, sizeSqm: 200 });

    expect(larger.price).toBeGreaterThan(smaller.price);
  });

  it("handles an unknown compound without throwing", async () => {
    const model = assertGuard("model.json", readJsonFile("model.json"), isModelFile);
    const base = createDefaultPredictionInput(model.OPT);
    const result = await predictPrice({ ...base, compound: "A compound not in the model" });

    expect(Number.isFinite(result.price)).toBe(true);
    expect(result.usedInfrequentCompound).toBe(true);
    expect(result.source).toBe("gradient-boosting");
  });
});
