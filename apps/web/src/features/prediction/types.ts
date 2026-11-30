import type { PredictionInput } from "@/features/prediction/schema";

export interface Kpi {
  id: string;
  label: string;
  value: string;
  delta: string;
  positive: boolean;
  tone?: "positive" | "neutral" | "negative";
}

export type ModelCategoryKey =
  | "type"
  | "region"
  | "city"
  | "sub_area"
  | "compound"
  | "payment_method";

export type ModelNumericKey = "log_size" | "bedrooms_n" | "bathrooms_n";

export type ModelBinaryKey =
  | "is_studio"
  | "maid_room"
  | "fully_finished"
  | "semi_finished"
  | "furnished"
  | "sea_view"
  | "garden"
  | "pool"
  | "resale"
  | "ready_to_move";

export interface ModelRow {
  log_size: number;
  bedrooms_n: number;
  bathrooms_n: number;
  is_studio: number | boolean;
  maid_room: number | boolean;
  fully_finished: number | boolean;
  semi_finished: number | boolean;
  furnished: number | boolean;
  sea_view: number | boolean;
  garden: number | boolean;
  pool: number | boolean;
  resale: number | boolean;
  ready_to_move: number | boolean;
  type: string;
  region: string;
  city: string;
  sub_area: string;
  compound: string;
  payment_method: string;
}

export interface ModelTree {
  f: number[];
  t: number[];
  l: number[];
  r: number[];
  v: number[];
}

export interface CategorySpec {
  idx: Record<string, number>;
  infrequent: number;
}

export interface ModelEngineSpec {
  base: number;
  trees: ModelTree[];
  n_out: number;
  mean: [number, number, number];
  scale: [number, number, number];
  cat: Record<ModelCategoryKey, CategorySpec>;
  q: [number, number];
  binary: ModelBinaryKey[];
}

export interface ModelReference {
  rows: ModelRow[];
  pred: number[];
}

export interface CityOptions {
  sub: string[];
  comp: Record<string, string>;
}

export interface ModelOptions {
  types: string[];
  pay: string[];
  tree: Record<string, Record<string, CityOptions>>;
  regions: string[];
  seg: Record<string, [number, number]>;
}

export interface ModelFile {
  ME: ModelEngineSpec;
  REF: ModelReference;
  OPT: ModelOptions;
}

export interface DatasetInfo {
  source: string;
  collection_date: string;
  raw_rows: number;
  clean_rows: number;
  train_rows: number;
  test_rows: number;
  unique_home_groups: number;
  split: string;
  price_type: string;
}

export interface ModelComparisonRow {
  rank: number;
  model: string;
  type: string;
  median_error_pct: number;
  within_10_pct: number;
  within_20_pct: number;
  r2_log: number;
  rmse_log: number;
  mae_m_egp: number;
  cv_rmse_log: number;
}

export interface PriceGroupError {
  group: string;
  listings: number;
  median_error_pct: number;
  bias_pct: number;
}

export interface PredictionInterval {
  coverage: number;
  lower_factor: number;
  upper_factor: number;
}

export interface ModelMetricFile {
  primary_model: string;
  best_by_cv: string;
  note: string;
  models: ModelComparisonRow[];
  error_by_price_group: PriceGroupError[];
  prediction_interval: PredictionInterval;
  dataset: DatasetInfo;
}

export interface FeatureImportanceItem {
  feature: string;
  label: string;
  splits: number;
  share: number;
}

export interface FeatureImportanceFile {
  method: string;
  note: string;
  features: FeatureImportanceItem[];
}

export interface SegmentRow {
  region: string;
  type: string;
  median_ppsqm: number;
  listings: number;
}

export interface SegmentsFile {
  unit: string;
  segments: SegmentRow[];
}

export interface PlacePoint {
  name: string;
  lat: number;
  lng: number;
}

export interface PlacesFile {
  approximate: boolean;
  note: string;
  regions: PlacePoint[];
  cities: PlacePoint[];
}

export interface PredictionResult {
  price: number;
  low: number;
  high: number;
  pricePerSqm: number;
  usedInfrequentCompound: boolean;
  medianPerSqmForSegment: number | null;
  segmentListings: number;
  source: "gradient-boosting";
  input: PredictionInput;
}
