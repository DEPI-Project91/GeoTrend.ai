import { loadModel, scoreInput } from "@/features/prediction/model";
import { validatePredictionInput, segmentFor } from "@/features/prediction/schema";
import type { PredictionInput } from "@/features/prediction/schema";
import type {
  FeatureImportanceFile,
  ModelOptions,
  PlacesFile,
  PredictionResult,
  SegmentsFile,
  ModelMetricFile,
} from "@/features/prediction/types";

async function readJson<T>(file: string): Promise<T> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${file}`);
  if (!response.ok) throw new Error(`Could not load ${file} (${response.status}).`);
  return (await response.json()) as T;
}

export function getModelMetrics(): Promise<ModelMetricFile> {
  return readJson<ModelMetricFile>("model_metrics.json");
}

export function getFeatureImportance(): Promise<FeatureImportanceFile> {
  return readJson<FeatureImportanceFile>("feature_importance.json");
}

export function getSegments(): Promise<SegmentsFile> {
  return readJson<SegmentsFile>("segments.json");
}

export function getPlaces(): Promise<PlacesFile> {
  return readJson<PlacesFile>("places.json");
}

export async function getModelOptions(): Promise<ModelOptions> {
  const model = await loadModel();
  return model.options;
}

export async function predictPrice(input: PredictionInput): Promise<PredictionResult> {
  const errors = validatePredictionInput(input);
  if (errors.length > 0) throw new Error(errors[0]);

  const model = await loadModel();
  const scored = scoreInput(model, input);
  const segment = segmentFor(model.options, input.region, input.type);

  return {
    price: scored.price,
    low: scored.low,
    high: scored.high,
    pricePerSqm: scored.price / input.sizeSqm,
    usedInfrequentCompound: scored.usedInfrequentCompound,
    medianPerSqmForSegment: segment?.[0] ?? null,
    segmentListings: segment?.[1] ?? 0,
    source: "gradient-boosting",
    input,
  };
}
