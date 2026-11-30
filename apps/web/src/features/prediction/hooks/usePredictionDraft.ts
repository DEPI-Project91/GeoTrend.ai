import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import {
  cityOptions,
  createDefaultPredictionInput,
  createPredictionDraft,
  findRegionForCity,
  regionOptions,
  subAreaOptions,
  type PredictionDraft,
} from "@/features/prediction/schema";
import type { ModelOptions } from "@/features/prediction/types";

export function usePredictionDraft(
  options: ModelOptions | undefined,
  regionParam?: string | null,
  cityParam?: string | null,
): [PredictionDraft | null, Dispatch<SetStateAction<PredictionDraft | null>>] {
  const [draft, setDraft] = useState<PredictionDraft | null>(null);

  useEffect(() => {
    if (!options) return;
    const base = createPredictionDraft(createDefaultPredictionInput(options));
    const regions = regionOptions(options);
    const cityRegion = cityParam ? findRegionForCity(options, cityParam) : null;
    const region = regionParam && regions.includes(regionParam) ? regionParam : cityRegion ?? base.region;
    const cities = cityOptions(options, region);
    const city = cityParam && cities.includes(cityParam) ? cityParam : cities[0] ?? "";
    setDraft({
      ...base,
      region,
      city,
      subArea: subAreaOptions(options, region, city)[0] ?? "",
      compound: "",
    });
  }, [options, regionParam, cityParam]);

  return [draft, setDraft];
}
