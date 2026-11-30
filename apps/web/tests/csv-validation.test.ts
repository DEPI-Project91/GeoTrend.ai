import { describe, expect, it } from "vitest";
import {
  BATCH_ROW_LIMIT,
  CSV_HEADERS,
  buildCsvTemplate,
  buildResultsCsv,
  csvLine,
  parseCsvRows,
  validateCsvRows,
} from "@/features/insights/csv";
import { STANDARD_DISCLAIMER } from "@/features/insights/tools";
import { emptyFlags, toPredictionInput } from "@/features/prediction/schema";
import type { ModelOptions, PredictionResult } from "@/features/prediction/types";

const options: ModelOptions = {
  types: ["Apartment"],
  pay: ["Cash", "Installments", "Unknown"],
  regions: ["Cairo"],
  tree: { Cairo: { "Nasr City": { sub: ["Sub A"], comp: {} } } },
  seg: {},
};

function validRow(): Record<string, string> {
  return {
    type: "Apartment",
    region: "Cairo",
    city: "Nasr City",
    sub_area: "Sub A",
    compound: "",
    size_sqm: "140",
    bedrooms: "3",
    bathrooms: "2",
    payment_method: "Cash",
    ...Object.fromEntries(Object.keys(emptyFlags()).map((key) => [key, "false"])),
  };
}

describe("CSV batch validation", () => {
  it("builds a header-only template from the expected columns", () => {
    expect(buildCsvTemplate()).toBe(CSV_HEADERS.join(","));
  });

  it("parses a CSV and accepts a valid row", () => {
    const text = `${csvLine(CSV_HEADERS)}\n${csvLine(Object.values(validRow()))}`;
    const parsed = parseCsvRows(text);
    expect(parsed.errors).toEqual([]);

    const result = validateCsvRows(parsed.rows, options);
    expect(result.errors).toEqual([]);
    expect(result.inputs[0].sizeSqm).toBe(140);
    expect(result.inputs[0].paymentMethod).toBe("Cash");
  });

  it("lists errors by row and rejects unknown categorical values", () => {
    const invalid: Record<string, string> = { ...validRow(), region: "Nowhere", payment_method: "Installment", size_sqm: "10" };
    invalid.fully_finished = "maybe";
    const result = validateCsvRows([validRow(), invalid], options);

    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].row).toBe(3);
    expect(result.errors[0].messages.join(" ")).toContain('Unknown region "Nowhere"');
    expect(result.errors[0].messages.join(" ")).toContain('Unknown payment_method "Installment"');
    expect(result.errors[0].messages.join(" ")).toContain("size_sqm must be between");
    expect(result.errors[0].messages.join(" ")).toContain("fully_finished must be true or false");
  });

  it("enforces the 500-row limit", () => {
    const rows = Array.from({ length: BATCH_ROW_LIMIT + 1 }, () => validRow());
    const result = validateCsvRows(rows, options);
    expect(result.tooManyRows).toBe(true);
    expect(result.inputs).toHaveLength(BATCH_ROW_LIMIT);
  });

  it("includes sample size and the standard disclaimer in results CSV", () => {
    const result: PredictionResult = {
      price: 1000000,
      low: 900000,
      high: 1100000,
      pricePerSqm: 7143,
      usedInfrequentCompound: false,
      medianPerSqmForSegment: 7000,
      segmentListings: 120,
      source: "gradient-boosting",
      input: toPredictionInput({
        type: "Apartment",
        region: "Cairo",
        city: "Nasr City",
        subArea: "Sub A",
        compound: "",
        sizeSqm: 140,
        bedrooms: 3,
        bathrooms: 2,
        paymentMethod: "Cash",
        flags: emptyFlags(),
      }),
    };
    const csv = buildResultsCsv([result]);
    expect(csv).toContain("120");
    expect(csv).toContain(STANDARD_DISCLAIMER);
  });
});
