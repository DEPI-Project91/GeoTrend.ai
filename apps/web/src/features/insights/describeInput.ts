import { FLAG_KEYS, FLAG_LABELS } from "@/features/prediction/schema";
import { formatInteger } from "@/features/prediction/format";
import type { PredictionResult } from "@/features/prediction/types";

export function describeInput(result: PredictionResult): string {
  const { input } = result;
  const activeFlags = FLAG_KEYS.filter((key) => input.flags[key]).map((key) => FLAG_LABELS[key]);
  const parts = [
    input.type,
    input.region,
    input.city,
    `${formatInteger(input.sizeSqm)} m²`,
    `${input.bedrooms} bed${input.bedrooms === 1 ? "" : "s"}`,
    `${input.bathrooms} bath${input.bathrooms === 1 ? "" : "s"}`,
    input.paymentMethod,
    ...activeFlags,
  ];
  return parts.join(" · ");
}
