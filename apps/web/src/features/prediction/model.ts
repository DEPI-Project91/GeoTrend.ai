import type { PredictionInput } from "@/features/prediction/schema";
import type {
  CategorySpec,
  ModelBinaryKey,
  ModelCategoryKey,
  ModelFile,
  ModelOptions,
  ModelRow,
} from "@/features/prediction/types";

const NUMERIC_KEYS = ["log_size", "bedrooms_n", "bathrooms_n"] as const;
const CATEGORY_KEYS: ModelCategoryKey[] = [
  "type",
  "region",
  "city",
  "sub_area",
  "compound",
  "payment_method",
];

interface CompiledTree {
  f: Int16Array;
  t: Float64Array;
  l: Int32Array;
  r: Int32Array;
  v: Float64Array;
}

interface CompiledCategory {
  idx: Map<string, number>;
  infrequent: number;
}

export interface CompiledModel {
  base: number;
  nOut: number;
  mean: Float64Array;
  scale: Float64Array;
  binary: ModelBinaryKey[];
  cat: Record<ModelCategoryKey, CompiledCategory>;
  q: [number, number];
  trees: CompiledTree[];
  options: ModelOptions;
}

export interface ModelScore {
  logPrice: number;
  price: number;
  low: number;
  high: number;
  usedInfrequentCompound: boolean;
}

export function compileModel(model: ModelFile): CompiledModel {
  const cat = {} as Record<ModelCategoryKey, CompiledCategory>;
  for (const key of CATEGORY_KEYS) {
    const spec: CategorySpec = model.ME.cat[key];
    cat[key] = {
      idx: new Map(Object.entries(spec.idx)),
      infrequent: spec.infrequent,
    };
  }

  const trees = model.ME.trees.map((tree) => {
    const length = tree.f.length;
    const compiled: CompiledTree = {
      f: new Int16Array(length),
      t: new Float64Array(length),
      l: new Int32Array(length),
      r: new Int32Array(length),
      v: new Float64Array(length),
    };
    for (let n = 0; n < length; n += 1) {
      compiled.f[n] = tree.f[n];
      compiled.t[n] = tree.t[n];
      compiled.l[n] = tree.l[n];
      compiled.r[n] = tree.r[n];
      compiled.v[n] = tree.v[n];
    }
    return compiled;
  });

  return {
    base: model.ME.base,
    nOut: model.ME.n_out,
    mean: Float64Array.from(model.ME.mean),
    scale: Float64Array.from(model.ME.scale),
    binary: [...model.ME.binary],
    cat,
    q: [...model.ME.q] as [number, number],
    trees,
    options: model.OPT,
  };
}

let modelPromise: Promise<CompiledModel> | null = null;

export function loadModel(): Promise<CompiledModel> {
  if (!modelPromise) {
    modelPromise = fetch(`${import.meta.env.BASE_URL}data/model.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load model.json (${response.status}).`);
        return response.json() as Promise<ModelFile>;
      })
      .then((model) => compileModel(model))
      .catch((error: unknown) => {
        modelPromise = null;
        throw error;
      });
  }
  return modelPromise;
}

export function toModelRow(input: PredictionInput): ModelRow {
  return {
    log_size: Math.log(input.sizeSqm),
    bedrooms_n: input.bedrooms,
    bathrooms_n: input.bathrooms,
    is_studio: input.bedrooms === 0,
    maid_room: input.flags.maid_room,
    fully_finished: input.flags.fully_finished,
    semi_finished: input.flags.semi_finished,
    furnished: input.flags.furnished,
    sea_view: input.flags.sea_view,
    garden: input.flags.garden,
    pool: input.flags.pool,
    resale: input.flags.resale,
    ready_to_move: input.flags.ready_to_move,
    type: input.type,
    region: input.region,
    city: input.city,
    sub_area: input.subArea,
    compound: input.compound,
    payment_method: input.paymentMethod,
  };
}

function isInfrequent(model: CompiledModel, key: ModelCategoryKey, value: string): boolean {
  return model.cat[key].idx.get(value) === undefined;
}

export function scoreRow(model: CompiledModel, row: ModelRow): ModelScore {
  const x = new Float64Array(model.nOut);

  for (let i = 0; i < NUMERIC_KEYS.length; i += 1) {
    x[i] = (row[NUMERIC_KEYS[i]] - model.mean[i]) / model.scale[i];
  }

  const rawRow = row as unknown as Record<string, number | boolean | string>;
  for (let i = 0; i < model.binary.length; i += 1) {
    x[3 + i] = rawRow[model.binary[i]] ? 1 : 0;
  }

  for (const key of CATEGORY_KEYS) {
    const spec = model.cat[key];
    const value = String(row[key]);
    let column = spec.idx.get(value);
    if (column === undefined) column = spec.infrequent;
    if (column >= 0) x[column] = 1;
  }

  let score = model.base;
  for (const tree of model.trees) {
    let node = 0;
    while (tree.f[node] >= 0) {
      node = x[tree.f[node]] <= tree.t[node] + 1e-9 ? tree.l[node] : tree.r[node];
    }
    score += tree.v[node];
  }

  return {
    logPrice: score,
    price: Math.exp(score),
    low: Math.exp(score + model.q[0]),
    high: Math.exp(score + model.q[1]),
    usedInfrequentCompound:
      isInfrequent(model, "compound", row.compound) || isInfrequent(model, "sub_area", row.sub_area),
  };
}

export function scoreInput(model: CompiledModel, input: PredictionInput): ModelScore {
  return scoreRow(model, toModelRow(input));
}
