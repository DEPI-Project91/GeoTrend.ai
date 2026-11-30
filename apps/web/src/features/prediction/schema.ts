import type { ModelOptions } from "@/features/prediction/types";

export const FLAG_KEYS = [
  "maid_room",
  "fully_finished",
  "semi_finished",
  "furnished",
  "sea_view",
  "garden",
  "pool",
  "resale",
  "ready_to_move",
] as const;

export type FlagKey = (typeof FLAG_KEYS)[number];
export type PropertyFlags = Record<FlagKey, boolean>;

export const FLAG_LABELS: Record<FlagKey, string> = {
  maid_room: "Maid room",
  fully_finished: "Fully finished",
  semi_finished: "Semi finished",
  furnished: "Furnished",
  sea_view: "Sea view",
  garden: "Garden",
  pool: "Pool",
  resale: "Resale",
  ready_to_move: "Ready to move",
};

export const SIZE_MIN = 15;
export const SIZE_MAX = 5000;

export interface PredictionInput {
  type: string;
  region: string;
  city: string;
  subArea: string;
  compound: string;
  sizeSqm: number;
  bedrooms: number;
  bathrooms: number;
  paymentMethod: string;
  flags: PropertyFlags;
}

export interface PredictionDraft {
  type: string;
  region: string;
  city: string;
  subArea: string;
  compound: string;
  sizeSqm: number | string;
  bedrooms: number | string;
  bathrooms: number | string;
  paymentMethod: string;
  flags: PropertyFlags;
}

export function emptyFlags(): PropertyFlags {
  return {
    maid_room: false,
    fully_finished: false,
    semi_finished: false,
    furnished: false,
    sea_view: false,
    garden: false,
    pool: false,
    resale: false,
    ready_to_move: false,
  };
}

export function createDefaultPredictionInput(options: ModelOptions): PredictionInput {
  const region = options.regions[0] ?? Object.keys(options.tree)[0] ?? "";
  const city = Object.keys(options.tree[region] ?? {})[0] ?? "";
  const subArea = options.tree[region]?.[city]?.sub[0] ?? "";

  return {
    type: options.types[0] ?? "",
    region,
    city,
    subArea,
    compound: "",
    sizeSqm: 140,
    bedrooms: 3,
    bathrooms: 2,
    paymentMethod: options.pay[0] ?? "",
    flags: emptyFlags(),
  };
}

export function createPredictionDraft(input: PredictionInput): PredictionDraft {
  return {
    ...input,
    flags: { ...input.flags },
  };
}

export function validatePredictionInput(input: PredictionInput): string[] {
  const errors: string[] = [];

  if (!input.type) errors.push("Select a property type.");
  if (!input.region) errors.push("Select a region.");
  if (!input.city) errors.push("Select a city.");
  if (!input.subArea) errors.push("Select a sub area.");
  if (!input.paymentMethod) errors.push("Select a payment method.");
  if (!Number.isFinite(input.sizeSqm) || input.sizeSqm < SIZE_MIN || input.sizeSqm > SIZE_MAX) {
    errors.push(`Size must be between ${SIZE_MIN} and ${SIZE_MAX} sqm.`);
  }
  if (!Number.isInteger(input.bedrooms) || input.bedrooms < 0) {
    errors.push("Bedrooms must be a whole number of 0 or more (0 = studio).");
  }
  if (!Number.isInteger(input.bathrooms) || input.bathrooms < 1) {
    errors.push("Bathrooms must be a whole number of 1 or more.");
  }

  return errors;
}

export function toPredictionInput(draft: PredictionDraft): PredictionInput {
  const readNumber = (value: number | string, label: string): number => {
    const raw = typeof value === "string" ? value.trim() : String(value);
    if (!raw) throw new Error(`Enter a value for ${label}.`);
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) throw new Error(`Enter a valid number for ${label}.`);
    return parsed;
  };

  const input: PredictionInput = {
    type: draft.type,
    region: draft.region,
    city: draft.city,
    subArea: draft.subArea,
    compound: draft.compound.trim(),
    sizeSqm: readNumber(draft.sizeSqm, "Size"),
    bedrooms: readNumber(draft.bedrooms, "Bedrooms"),
    bathrooms: readNumber(draft.bathrooms, "Bathrooms"),
    paymentMethod: draft.paymentMethod,
    flags: { ...draft.flags },
  };

  const errors = validatePredictionInput(input);
  if (errors.length > 0) throw new Error(errors[0]);
  return input;
}

export function regionOptions(options: ModelOptions): string[] {
  return options.regions.filter((region) => Boolean(options.tree[region]));
}

export function cityOptions(options: ModelOptions, region: string): string[] {
  return Object.keys(options.tree[region] ?? {});
}

export function subAreaOptions(options: ModelOptions, region: string, city: string): string[] {
  return options.tree[region]?.[city]?.sub ?? [];
}

export function compoundOptions(options: ModelOptions, region: string, city: string): string[] {
  return Object.keys(options.tree[region]?.[city]?.comp ?? {}).sort((a, b) => a.localeCompare(b));
}

export function compoundSubArea(
  options: ModelOptions,
  region: string,
  city: string,
  compound: string,
): string | null {
  return options.tree[region]?.[city]?.comp?.[compound] ?? null;
}

export function findRegionForCity(options: ModelOptions, city: string): string | null {
  for (const [region, cities] of Object.entries(options.tree)) {
    if (cities[city]) return region;
  }
  return null;
}

export function segmentFor(
  options: ModelOptions,
  region: string,
  type: string,
): [number, number] | undefined {
  return options.seg[`${region}|${type}`];
}
