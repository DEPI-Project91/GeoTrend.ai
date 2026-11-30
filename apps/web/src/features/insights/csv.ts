import Papa from "papaparse";
import { STANDARD_DISCLAIMER } from "@/features/insights/tools";
import {
  FLAG_KEYS,
  SIZE_MAX,
  SIZE_MIN,
  cityOptions,
  regionOptions,
  subAreaOptions,
  toPredictionInput,
  type PredictionDraft,
  type PredictionInput,
} from "@/features/prediction/schema";
import type { ModelOptions, PredictionResult } from "@/features/prediction/types";

export const BATCH_ROW_LIMIT = 500;
export const BATCH_CHUNK_SIZE = 50;
export const CSV_HEADERS = [
  "type",
  "region",
  "city",
  "sub_area",
  "compound",
  "size_sqm",
  "bedrooms",
  "bathrooms",
  "payment_method",
  ...FLAG_KEYS,
] as const;

export interface CsvRowError {
  row: number;
  messages: string[];
}

export interface CsvValidationResult {
  inputs: PredictionInput[];
  errors: CsvRowError[];
  tooManyRows: boolean;
}

export interface ParsedCsv {
  rows: Record<string, string>[];
  errors: string[];
}

function escapeCsv(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

export function csvLine(values: readonly string[]): string {
  return values.map(escapeCsv).join(",");
}

export function buildCsvTemplate(): string {
  return CSV_HEADERS.join(",");
}

export function parseCsvRows(text: string): ParsedCsv {
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (header) => header.trim(),
  });
  const rows = parsed.data.map((row) => {
    const normalized: Record<string, string> = {};
    for (const [key, value] of Object.entries(row)) normalized[key.trim()] = String(value ?? "").trim();
    return normalized;
  });
  const errors = parsed.errors.map((error) => `Row ${(error.row ?? 0) + 2}: ${error.message}`);
  const headers = Object.keys(rows[0] ?? {});
  const missing = CSV_HEADERS.filter((header) => !headers.includes(header));
  if (rows.length > 0 && missing.length > 0) errors.push(`Missing columns: ${missing.join(", ")}.`);
  return { rows, errors };
}

function parseFlag(value: string, field: string, messages: string[]): boolean {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return false;
  if (["true", "1", "yes"].includes(normalized)) return true;
  if (["false", "0", "no"].includes(normalized)) return false;
  messages.push(`${field} must be true or false.`);
  return false;
}

export function validateCsvRows(rows: readonly Record<string, string>[], options: ModelOptions): CsvValidationResult {
  const inputs: PredictionInput[] = [];
  const errors: CsvRowError[] = [];
  const tooManyRows = rows.length > BATCH_ROW_LIMIT;
  const boundedRows = rows.slice(0, BATCH_ROW_LIMIT);

  boundedRows.forEach((row, index) => {
    const rowNumber = index + 2;
    const messages: string[] = [];
    const read = (key: string) => String(row[key] ?? "").trim();

    const type = read("type");
    const region = read("region");
    const city = read("city");
    const subArea = read("sub_area");
    const paymentMethod = read("payment_method");
    const sizeSqm = Number(read("size_sqm"));
    const bedrooms = Number(read("bedrooms"));
    const bathrooms = Number(read("bathrooms"));

    if (!options.types.includes(type)) messages.push(`Unknown type "${type}".`);
    if (!regionOptions(options).includes(region)) messages.push(`Unknown region "${region}".`);
    if (region && !cityOptions(options, region).includes(city)) messages.push(`Unknown city "${city}" for ${region}.`);
    if (region && city && !subAreaOptions(options, region, city).includes(subArea)) {
      messages.push(`Unknown sub_area "${subArea}" for ${region} · ${city}.`);
    }
    if (!options.pay.includes(paymentMethod)) messages.push(`Unknown payment_method "${paymentMethod}".`);
    if (!Number.isFinite(sizeSqm) || sizeSqm < SIZE_MIN || sizeSqm > SIZE_MAX) {
      messages.push(`size_sqm must be between ${SIZE_MIN} and ${SIZE_MAX}.`);
    }
    if (!Number.isInteger(bedrooms) || bedrooms < 0) messages.push("bedrooms must be a whole number of 0 or more.");
    if (!Number.isInteger(bathrooms) || bathrooms < 1) messages.push("bathrooms must be a whole number of 1 or more.");

    const flags = {} as PredictionDraft["flags"];
    for (const key of FLAG_KEYS) flags[key] = parseFlag(read(key), key, messages);

    if (messages.length > 0) {
      errors.push({ row: rowNumber, messages });
      return;
    }

    try {
      inputs.push(
        toPredictionInput({
          type,
          region,
          city,
          subArea,
          compound: read("compound"),
          sizeSqm,
          bedrooms,
          bathrooms,
          paymentMethod,
          flags,
        }),
      );
    } catch (caught) {
      errors.push({
        row: rowNumber,
        messages: [caught instanceof Error ? caught.message : "Invalid row."],
      });
    }
  });

  return { inputs, errors, tooManyRows };
}

export function buildResultsCsv(results: readonly PredictionResult[]): string {
  const header = csvLine([
    "region",
    "city",
    "type",
    "size_sqm",
    "bedrooms",
    "bathrooms",
    "payment_method",
    "predicted_egp",
    "low_egp",
    "high_egp",
    "price_per_sqm_egp",
    "segment_listings",
    "disclaimer",
  ]);
  const lines = results.map((result) =>
    csvLine([
      result.input.region,
      result.input.city,
      result.input.type,
      String(result.input.sizeSqm),
      String(result.input.bedrooms),
      String(result.input.bathrooms),
      result.input.paymentMethod,
      String(Math.round(result.price)),
      String(Math.round(result.low)),
      String(Math.round(result.high)),
      String(Math.round(result.pricePerSqm)),
      String(result.segmentListings),
      STANDARD_DISCLAIMER,
    ]),
  );
  return [header, ...lines].join("\n");
}
