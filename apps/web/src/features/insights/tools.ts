import {
  FLAG_LABELS,
  SIZE_MAX,
  SIZE_MIN,
  type PredictionInput,
} from "@/features/prediction/schema";
import { getSegments, predictPrice } from "@/features/prediction/service";
import type { PredictionResult, SegmentsFile, SegmentRow } from "@/features/prediction/types";

export const STANDARD_DISCLAIMER = "Statistical estimate from asking prices, not a valuation";
export const MIN_SEGMENT_LISTINGS = 50;
export const CASH_PAYMENT = "Cash";
export const INSTALLMENTS_PAYMENT = "Installments";

type WhatIfFlag =
  | "fully_finished"
  | "semi_finished"
  | "furnished"
  | "sea_view"
  | "pool"
  | "garden"
  | "ready_to_move";

export interface WhatIfChange {
  id: string;
  label: string;
  apply: (input: PredictionInput) => PredictionInput;
}

export interface WhatIfRow {
  id: string;
  label: string;
  changedInput: PredictionInput;
  price: number;
  basePrice: number;
  deltaEgp: number;
  deltaPercent: number;
  sampleSize: number;
}

function flagChange(flag: WhatIfFlag): WhatIfChange {
  return {
    id: flag,
    label: FLAG_LABELS[flag],
    apply: (input) => ({ ...input, flags: { ...input.flags, [flag]: true } }),
  };
}

export const DEFAULT_WHAT_IF_CHANGES: readonly WhatIfChange[] = [
  flagChange("fully_finished"),
  flagChange("semi_finished"),
  flagChange("furnished"),
  flagChange("sea_view"),
  flagChange("pool"),
  flagChange("garden"),
  flagChange("ready_to_move"),
  {
    id: "size-minus-20",
    label: "Size −20%",
    apply: (input) => ({
      ...input,
      sizeSqm: Math.max(SIZE_MIN, Math.round(input.sizeSqm * 0.8)),
    }),
  },
  {
    id: "size-plus-20",
    label: "Size +20%",
    apply: (input) => ({
      ...input,
      sizeSqm: Math.min(SIZE_MAX, Math.round(input.sizeSqm * 1.2)),
    }),
  },
  { id: "bedroom-plus-one", label: "+1 bedroom", apply: (input) => ({ ...input, bedrooms: input.bedrooms + 1 }) },
  {
    id: "payment-cash",
    label: `Payment: ${CASH_PAYMENT}`,
    apply: (input) => ({ ...input, paymentMethod: CASH_PAYMENT }),
  },
  {
    id: "payment-installments",
    label: `Payment: ${INSTALLMENTS_PAYMENT}`,
    apply: (input) => ({ ...input, paymentMethod: INSTALLMENTS_PAYMENT }),
  },
];

export async function whatIf(
  baseInput: PredictionInput,
  changes: readonly WhatIfChange[] = DEFAULT_WHAT_IF_CHANGES,
): Promise<WhatIfRow[]> {
  const base = await predictPrice(baseInput);
  const rows = await Promise.all(
    changes.map(async (change) => {
      const changedInput = change.apply(baseInput);
      const changed = await predictPrice(changedInput);
      const deltaEgp = changed.price - base.price;
      return {
        id: change.id,
        label: change.label,
        changedInput,
        price: changed.price,
        basePrice: base.price,
        deltaEgp,
        deltaPercent: (deltaEgp / base.price) * 100,
        sampleSize: changed.segmentListings,
      };
    }),
  );
  return rows;
}

export type DealVerdict =
  | "below the expected range (possible bargain, or check the listing)"
  | "within the expected range"
  | "above the expected range";

export interface DealCheckResult {
  prediction: PredictionResult;
  askingPrice: number;
  ratio: number;
  verdict: DealVerdict;
  badge: "Below range" | "Within range" | "Above range";
  outsidePercent: number;
  outsideDirection: "below" | "above" | null;
  sampleSize: number;
}

export async function dealCheck(input: PredictionInput, askingPrice: number): Promise<DealCheckResult> {
  if (!Number.isFinite(askingPrice) || askingPrice <= 0) {
    throw new Error("Enter a positive asking price in EGP.");
  }

  const prediction = await predictPrice(input);
  const ratio = askingPrice / prediction.price;
  let verdict: DealVerdict = "within the expected range";
  let badge: DealCheckResult["badge"] = "Within range";
  let outsidePercent = 0;
  let outsideDirection: DealCheckResult["outsideDirection"] = null;

  if (askingPrice < prediction.low) {
    verdict = "below the expected range (possible bargain, or check the listing)";
    badge = "Below range";
    outsidePercent = ((prediction.low - askingPrice) / prediction.low) * 100;
    outsideDirection = "below";
  } else if (askingPrice > prediction.high) {
    verdict = "above the expected range";
    badge = "Above range";
    outsidePercent = ((askingPrice - prediction.high) / prediction.high) * 100;
    outsideDirection = "above";
  }

  return {
    prediction,
    askingPrice,
    ratio,
    verdict,
    badge,
    outsidePercent,
    outsideDirection,
    sampleSize: prediction.segmentListings,
  };
}

export interface BudgetFilters {
  type?: string;
  regions?: string[];
}

export interface BudgetRow {
  region: string;
  type: string;
  medianPerSqm: number;
  listings: number;
  affordableSqm: number;
}

export interface BudgetResult {
  budget: number;
  rows: BudgetRow[];
  unit: string;
  note: string;
}

export function parseBudgetInput(value: string): number {
  const normalized = value.trim().replace(/,/g, "");
  const shorthand = /^(\d+(?:\.\d+)?)\s*[mM]$/.exec(normalized);
  const amount = shorthand ? Number(shorthand[1]) * 1_000_000 : Number(normalized);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter a positive budget in EGP.");
  return amount;
}

export async function budgetFinder(budget: number, filters: BudgetFilters = {}): Promise<BudgetResult> {
  if (!Number.isFinite(budget) || budget <= 0) throw new Error("Enter a positive budget in EGP.");
  const segmentsFile: SegmentsFile = await getSegments();
  const selectedRegions = filters.regions?.filter(Boolean);
  const rows = segmentsFile.segments
    .filter((segment) => segment.listings >= MIN_SEGMENT_LISTINGS)
    .filter((segment) => !filters.type || segment.type === filters.type)
    .filter((segment) => !selectedRegions?.length || selectedRegions.includes(segment.region))
    .map((segment) => ({
      region: segment.region,
      type: segment.type,
      medianPerSqm: segment.median_ppsqm,
      listings: segment.listings,
      affordableSqm: budget / segment.median_ppsqm,
    }))
    .sort((a, b) => b.affordableSqm - a.affordableSqm);

  return {
    budget,
    rows,
    unit: segmentsFile.unit,
    note: "Uses medians of asking prices. Each row shows its listing sample size.",
  };
}

export interface CompareRow {
  region: string;
  medianPerSqm: number;
  listings: number;
  percentDifference: number;
}

export interface CompareResult {
  rows: CompareRow[];
  unit: string;
  note: string;
}

function weightedMedianPerSqm(rows: SegmentRow[]): number | null {
  if (rows.length === 0) return null;
  const sorted = [...rows].sort((a, b) => a.median_ppsqm - b.median_ppsqm);
  const totalListings = sorted.reduce((sum, row) => sum + row.listings, 0);
  if (totalListings <= 0) return sorted[0].median_ppsqm;
  let cumulative = 0;
  for (const row of sorted) {
    cumulative += row.listings;
    if (cumulative >= totalListings / 2) return row.median_ppsqm;
  }
  return sorted[sorted.length - 1].median_ppsqm;
}

export async function compareRegions(regions: string[], type?: string): Promise<CompareResult> {
  const selected = [...new Set(regions.map((region) => region.trim()).filter(Boolean))];
  if (selected.length < 2 || selected.length > 3) {
    throw new Error("Pick 2 or 3 distinct regions.");
  }

  const segmentsFile: SegmentsFile = await getSegments();
  const values = selected.map((region) => {
    const rows = segmentsFile.segments.filter(
      (segment) => segment.region === region && (!type || segment.type === type),
    );
    const medianPerSqm = weightedMedianPerSqm(rows);
    if (medianPerSqm === null) throw new Error(`No segment data for ${region}${type ? ` · ${type}` : ""}.`);
    return {
      region,
      medianPerSqm,
      listings: rows.reduce((sum, row) => sum + row.listings, 0),
    };
  });

  const base = values[0].medianPerSqm;
  return {
    rows: values.map((value) => ({
      ...value,
      percentDifference: ((value.medianPerSqm - base) / base) * 100,
    })),
    unit: segmentsFile.unit,
    note: "Medians of asking prices, weighted by listing count. Each row shows its sample size.",
  };
}
