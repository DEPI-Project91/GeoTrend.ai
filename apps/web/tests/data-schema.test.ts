import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type {
  CategorySpec,
  CityOptions,
  DatasetInfo,
  FeatureImportanceFile,
  FeatureImportanceItem,
  ModelBinaryKey,
  ModelComparisonRow,
  ModelFile,
  ModelMetricFile,
  ModelOptions,
  ModelRow,
  ModelTree,
  PlacesFile,
  PlacePoint,
  PredictionInterval,
  PriceGroupError,
  SegmentsFile,
  SegmentRow,
} from "@/features/prediction/types";
import { assertGuard, dataDirectory, hasExactKeys, isArrayOf, isNumber, isRecord, isString, readJsonFile } from "./fixtures";

const expectedFiles = [
  "feature_importance.json",
  "model.json",
  "model_metrics.json",
  "places.json",
  "segments.json",
] as const;

const BINARY_KEYS: ModelBinaryKey[] = [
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

const NUMERIC_KEYS = ["log_size", "bedrooms_n", "bathrooms_n"] as const;

const CATEGORY_KEYS = ["type", "region", "city", "sub_area", "compound", "payment_method"] as const;

function isNumberTuple3(value: unknown): value is [number, number, number] {
  return Array.isArray(value) && value.length === 3 && value.every(isNumber);
}

function isNumberTuple2(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && value.every(isNumber);
}

function isStringArray(value: unknown): value is string[] {
  return isArrayOf(value, isString);
}

function isCategorySpec(value: unknown): value is CategorySpec {
  if (!isRecord(value) || !hasExactKeys(value, ["idx", "infrequent"])) return false;
  if (!isRecord(value.idx) || !Object.values(value.idx).every(isNumber)) return false;
  return isNumber(value.infrequent);
}

function isModelTree(value: unknown): value is ModelTree {
  if (!isRecord(value) || !hasExactKeys(value, ["f", "t", "l", "r", "v"])) return false;
  if (!isArrayOf(value.f, isNumber) || !isArrayOf(value.t, isNumber)) return false;
  if (!isArrayOf(value.l, isNumber) || !isArrayOf(value.r, isNumber)) return false;
  if (!isArrayOf(value.v, isNumber)) return false;
  const length = value.f.length;
  return [value.t, value.l, value.r, value.v].every((array) => (array as number[]).length === length);
}

function isModelRow(value: unknown): value is ModelRow {
  if (!isRecord(value)) return false;
  const keys = [...NUMERIC_KEYS, ...BINARY_KEYS, ...CATEGORY_KEYS];
  if (!hasExactKeys(value, keys)) return false;
  if (!NUMERIC_KEYS.every((key) => isNumber(value[key]))) return false;
  if (!BINARY_KEYS.every((key) => typeof value[key] === "number" || typeof value[key] === "boolean")) return false;
  return CATEGORY_KEYS.every((key) => isString(value[key]));
}

function isCityOptions(value: unknown): value is CityOptions {
  if (!isRecord(value) || !hasExactKeys(value, ["sub", "comp"])) return false;
  if (!isStringArray(value.sub) || !isRecord(value.comp)) return false;
  return Object.values(value.comp).every(isString);
}

function isModelOptions(value: unknown): value is ModelOptions {
  if (!isRecord(value) || !hasExactKeys(value, ["types", "pay", "tree", "regions", "seg"])) return false;
  if (!isStringArray(value.types) || !isStringArray(value.pay) || !isStringArray(value.regions)) return false;
  if (!isRecord(value.tree)) return false;

  const citiesAreValid = Object.values(value.tree).every(
    (cities) => isRecord(cities) && Object.values(cities).every(isCityOptions),
  );
  if (!citiesAreValid) return false;

  if (!isRecord(value.seg)) return false;
  return Object.values(value.seg).every(isNumberTuple2);
}

function isModelFile(value: unknown): value is ModelFile {
  if (!isRecord(value) || !hasExactKeys(value, ["ME", "REF", "OPT"])) return false;
  const me = value.ME;
  const ref = value.REF;
  if (!isRecord(me) || !isRecord(ref)) return false;
  if (!hasExactKeys(me, ["base", "trees", "n_out", "mean", "scale", "cat", "q", "binary"])) return false;
  if (!hasExactKeys(ref, ["rows", "pred"])) return false;
  if (!isNumber(me.base) || !isNumber(me.n_out)) return false;
  if (!isNumberTuple3(me.mean) || !isNumberTuple3(me.scale)) return false;
  if (!isNumberTuple2(me.q) || !isArrayOf(me.binary, isString)) return false;
  if (!isArrayOf(me.trees, isModelTree) || me.trees.length !== 300) return false;
  if (!isRecord(me.cat) || !hasExactKeys(me.cat, CATEGORY_KEYS)) return false;
  if (!Object.values(me.cat).every(isCategorySpec)) return false;
  return isArrayOf(ref.rows, isModelRow) && isArrayOf(ref.pred, isNumber) && ref.rows.length === 40 && ref.pred.length === 40 && isModelOptions(value.OPT);
}

function isDatasetInfo(value: unknown): value is DatasetInfo {
  if (!isRecord(value)) return false;
  return hasExactKeys(value, [
    "source",
    "collection_date",
    "raw_rows",
    "clean_rows",
    "train_rows",
    "test_rows",
    "unique_home_groups",
    "split",
    "price_type",
  ]) &&
    isString(value.source) &&
    isString(value.collection_date) &&
    isNumber(value.raw_rows) &&
    isNumber(value.clean_rows) &&
    isNumber(value.train_rows) &&
    isNumber(value.test_rows) &&
    isNumber(value.unique_home_groups) &&
    isString(value.split) &&
    isString(value.price_type);
}

function isModelComparisonRow(value: unknown): value is ModelComparisonRow {
  if (!isRecord(value)) return false;
  return hasExactKeys(value, [
    "rank",
    "model",
    "type",
    "median_error_pct",
    "within_10_pct",
    "within_20_pct",
    "r2_log",
    "rmse_log",
    "mae_m_egp",
    "cv_rmse_log",
  ]) &&
    isNumber(value.rank) &&
    isString(value.model) &&
    isString(value.type) &&
    isNumber(value.median_error_pct) &&
    isNumber(value.within_10_pct) &&
    isNumber(value.within_20_pct) &&
    isNumber(value.r2_log) &&
    isNumber(value.rmse_log) &&
    isNumber(value.mae_m_egp) &&
    isNumber(value.cv_rmse_log);
}

function isPriceGroupError(value: unknown): value is PriceGroupError {
  return isRecord(value) &&
    hasExactKeys(value, ["group", "listings", "median_error_pct", "bias_pct"]) &&
    isString(value.group) &&
    isNumber(value.listings) &&
    isNumber(value.median_error_pct) &&
    isNumber(value.bias_pct);
}

function isPredictionInterval(value: unknown): value is PredictionInterval {
  return isRecord(value) &&
    hasExactKeys(value, ["coverage", "lower_factor", "upper_factor"]) &&
    isNumber(value.coverage) &&
    isNumber(value.lower_factor) &&
    isNumber(value.upper_factor);
}

function isModelMetricFile(value: unknown): value is ModelMetricFile {
  if (!isRecord(value)) return false;
  return hasExactKeys(value, [
    "primary_model",
    "best_by_cv",
    "note",
    "models",
    "error_by_price_group",
    "prediction_interval",
    "dataset",
  ]) &&
    isString(value.primary_model) &&
    isString(value.best_by_cv) &&
    isString(value.note) &&
    isArrayOf(value.models, isModelComparisonRow) &&
    isArrayOf(value.error_by_price_group, isPriceGroupError) &&
    isPredictionInterval(value.prediction_interval) &&
    isDatasetInfo(value.dataset);
}

function isFeatureImportanceItem(value: unknown): value is FeatureImportanceItem {
  return isRecord(value) &&
    hasExactKeys(value, ["feature", "label", "splits", "share"]) &&
    isString(value.feature) &&
    isString(value.label) &&
    isNumber(value.splits) &&
    isNumber(value.share);
}

function isFeatureImportanceFile(value: unknown): value is FeatureImportanceFile {
  return isRecord(value) &&
    hasExactKeys(value, ["method", "note", "features"]) &&
    isString(value.method) &&
    isString(value.note) &&
    isArrayOf(value.features, isFeatureImportanceItem);
}

function isSegmentRow(value: unknown): value is SegmentRow {
  return isRecord(value) &&
    hasExactKeys(value, ["region", "type", "median_ppsqm", "listings"]) &&
    isString(value.region) &&
    isString(value.type) &&
    isNumber(value.median_ppsqm) &&
    isNumber(value.listings);
}

function isSegmentsFile(value: unknown): value is SegmentsFile {
  return isRecord(value) &&
    hasExactKeys(value, ["unit", "segments"]) &&
    isString(value.unit) &&
    isArrayOf(value.segments, isSegmentRow);
}

function isPlacePoint(value: unknown): value is PlacePoint {
  return isRecord(value) &&
    hasExactKeys(value, ["name", "lat", "lng"]) &&
    isString(value.name) &&
    isNumber(value.lat) &&
    isNumber(value.lng);
}

function isPlacesFile(value: unknown): value is PlacesFile {
  return isRecord(value) &&
    hasExactKeys(value, ["approximate", "note", "regions", "cities"]) &&
    typeof value.approximate === "boolean" &&
    isString(value.note) &&
    isArrayOf(value.regions, isPlacePoint) &&
    isArrayOf(value.cities, isPlacePoint);
}

describe("public data files", () => {
  it("contains only the trained-model data files", () => {
    const actualFiles = readdirSync(dataDirectory, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .map((entry) => entry.name)
      .sort();
    expect(actualFiles).toEqual([...expectedFiles]);
  });

  it("validates model.json against ModelFile", () => {
    const model = assertGuard("model.json", readJsonFile("model.json"), isModelFile);
    expect(model.ME.trees).toHaveLength(300);
    expect(model.REF.rows).toHaveLength(40);
  });

  it("validates model_metrics.json against ModelMetricFile", () => {
    const metrics = assertGuard("model_metrics.json", readJsonFile("model_metrics.json"), isModelMetricFile);
    expect(metrics.models).toHaveLength(7);
    expect(metrics.dataset.clean_rows).toBeGreaterThan(0);
  });

  it("validates feature_importance.json against FeatureImportanceFile", () => {
    const importance = assertGuard(
      "feature_importance.json",
      readJsonFile("feature_importance.json"),
      isFeatureImportanceFile,
    );
    expect(importance.features.length).toBeGreaterThan(0);
  });

  it("validates segments.json against SegmentsFile", () => {
    const segments = assertGuard("segments.json", readJsonFile("segments.json"), isSegmentsFile);
    expect(segments.segments.length).toBeGreaterThan(0);
  });

  it("validates places.json against PlacesFile", () => {
    const places = assertGuard("places.json", readJsonFile("places.json"), isPlacesFile);
    expect(places.regions.length).toBeGreaterThan(0);
    expect(places.cities.length).toBeGreaterThan(0);
  });
});
