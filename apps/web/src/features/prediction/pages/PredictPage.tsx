import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Sparkles } from "lucide-react";
import { FormBanner } from "@/components/feedback/FormBanner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { logActivity } from "@/features/activity/log";
import { Can } from "@/features/auth/permissions";
import { describeInput } from "@/features/insights/describeInput";
import { storeReport } from "@/features/insights/report";
import { STANDARD_DISCLAIMER, whatIf, type WhatIfRow } from "@/features/insights/tools";
import { saveEstimate } from "@/features/insights/savedEstimates";
import { formatCompactEgp, formatEgp, formatInteger, formatPercent } from "@/features/prediction/format";
import { PropertyForm, PropertyFormSkeleton, RARE_NOTE } from "@/features/prediction/components/PropertyForm";
import { usePredictionDraft } from "@/features/prediction/hooks/usePredictionDraft";
import type { PredictionInput } from "@/features/prediction/schema";
import { getModelOptions, predictPrice } from "@/features/prediction/service";
import type { PredictionResult } from "@/features/prediction/types";

type Status = "idle" | "loading" | "success" | "error";
type WhatIfStatus = "idle" | "loading" | "success" | "error";

function whatIfSentence(row: WhatIfRow): string {
  const direction = row.deltaEgp >= 0 ? "raises" : "lowers";
  return `For this property, ${row.label.toLowerCase()} ${direction} the model estimate by ${formatCompactEgp(
    Math.abs(row.deltaEgp),
  )} (${formatPercent(Math.abs(row.deltaPercent))}).`;
}

function exportEstimate(result: PredictionResult): void {
  const rows = [
    ["region", "city", "type", "size_sqm", "bedrooms", "bathrooms", "payment_method", "estimate_egp", "low_egp", "high_egp", "segment_listings", "disclaimer"],
    [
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
      String(result.segmentListings),
      STANDARD_DISCLAIMER,
    ],
  ];
  const csv = rows
    .map((row) => row.map((value) => `"${value.replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "geotrend-estimate.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  logActivity("export", "Estimate CSV");
}

export function PredictPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const optionsQuery = useQuery({
    queryKey: ["model-options"],
    queryFn: getModelOptions,
    staleTime: Infinity,
  });
  const [draft, setDraft] = usePredictionDraft(
    optionsQuery.data,
    searchParams.get("region"),
    searchParams.get("city"),
  );
  const [status, setStatus] = useState<Status>("idle");
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [whatIfRows, setWhatIfRows] = useState<WhatIfRow[]>([]);
  const [whatIfStatus, setWhatIfStatus] = useState<WhatIfStatus>("idle");
  const [saved, setSaved] = useState(false);

  const options = optionsQuery.data;
  const isLoading = status === "loading";

  async function runWhatIf(input: PredictionInput) {
    setWhatIfStatus("loading");
    try {
      const rows = await whatIf(input);
      setWhatIfRows([...rows].sort((a, b) => Math.abs(b.deltaEgp) - Math.abs(a.deltaEgp)));
      setWhatIfStatus("success");
      logActivity("what-if", `${input.region} · ${input.type}`);
    } catch {
      setWhatIfStatus("error");
    }
  }

  async function onSubmit(input: PredictionInput) {
    setError(null);
    setResult(null);
    setWhatIfRows([]);
    setWhatIfStatus("idle");
    setSaved(false);
    setStatus("loading");
    try {
      const prediction = await predictPrice(input);
      setResult(prediction);
      logActivity("estimate", `${input.region} · ${input.city}`);
      setStatus("success");
      void runWhatIf(input);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not run the model.");
      setStatus("error");
    }
  }

  return (
    <div className="mx-auto w-full px-4 py-8 sm:px-6 lg:px-8">
      <header>
        <p className="text-xs font-medium tracking-[0.14em] text-primary">WORKSPACE</p>
        <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-tight lg:text-[40px]">Predict price</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Estimate a price from asking-price listings across Egypt.
        </p>
      </header>

      {optionsQuery.isError ? (
        <div className="mt-8">
          <FormBanner
            variant="error"
            title="Couldn’t load the model"
            action={
              <Button variant="outline" size="sm" onClick={() => void optionsQuery.refetch()}>
                Retry
              </Button>
            }
          >
            {optionsQuery.error instanceof Error ? optionsQuery.error.message : "Please try again."}
          </FormBanner>
        </div>
      ) : optionsQuery.isPending || !options || !draft ? (
        <div className="mt-8 grid items-start gap-6 lg:grid-cols-2" aria-busy="true" aria-label="Loading prediction form">
          <PropertyFormSkeleton />
          <Skeleton className="h-[420px] rounded-xl" />
        </div>
      ) : options.types.length === 0 || options.regions.length === 0 ? (
        <div className="mt-8 rounded-xl border bg-white p-6 text-sm text-muted-foreground" role="status">
          No prediction options are available in the model data.
        </div>
      ) : (
        <div className="mt-8 grid items-start gap-6 lg:grid-cols-2">
          <PropertyForm
            options={options}
            draft={draft}
            onChange={setDraft}
            onSubmit={onSubmit}
            loading={isLoading}
          />

          <section aria-live="polite" className="space-y-4">
            {isLoading ? (
              <div className="rounded-xl border bg-white p-6" aria-busy>
                <Skeleton className="h-6 w-2/3" />
                <Skeleton className="mt-3 h-4 w-full" />
                <Skeleton className="mt-6 h-24 w-full rounded-xl" />
                <div className="mt-4 space-y-3">
                  <Skeleton className="h-16 w-full rounded-xl" />
                  <Skeleton className="h-16 w-full rounded-xl" />
                  <Skeleton className="h-16 w-full rounded-xl" />
                </div>
              </div>
            ) : error ? (
              <FormBanner variant="error" title="Couldn’t estimate the price">
                {error} Adjust the details and try again.
              </FormBanner>
            ) : result ? (
              <>
                <article className="rounded-xl border bg-white p-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-xs font-medium tracking-[0.14em] text-primary">PREDICTION</p>
                      <h2 className="mt-2 break-words text-xl font-semibold">
                        {result.input.region} · {result.input.city}
                      </h2>
                      <p className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">
                        {describeInput(result)}
                      </p>
                    </div>
                    <span className="self-start rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-foreground">
                      Gradient boosting
                    </span>
                  </div>

                  <div className="mt-6 rounded-xl bg-secondary/60 p-5">
                    <p className="text-xs text-muted-foreground">Estimated price</p>
                    <p className="mt-2 break-words text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
                      {formatCompactEgp(result.price)}
                    </p>
                  </div>

                  <div className="mt-4 space-y-3">
                    <div className="rounded-xl border p-4">
                      <p className="text-xs text-muted-foreground">80% range</p>
                      <p className="mt-1 break-words text-lg font-semibold tabular-nums">
                        {formatCompactEgp(result.low)} – {formatCompactEgp(result.high)}
                      </p>
                    </div>
                    <div className="rounded-xl border p-4">
                      <p className="text-xs text-muted-foreground">Price per m²</p>
                      <p className="mt-1 text-lg font-semibold tabular-nums">{formatEgp(result.pricePerSqm)}/m²</p>
                    </div>
                    <div className="rounded-xl border p-4">
                      <p className="text-xs text-muted-foreground">
                        Median for {result.input.region} · {result.input.type}
                      </p>
                      {result.medianPerSqmForSegment === null ? (
                        <p className="mt-1 text-sm text-muted-foreground">No segment median available.</p>
                      ) : (
                        <p className="mt-1 break-words text-lg font-semibold tabular-nums">
                          {formatEgp(result.medianPerSqmForSegment)}/m²
                          <span className="ms-2 text-xs font-normal text-muted-foreground">
                            {formatInteger(result.segmentListings)} listings
                          </span>
                        </p>
                      )}
                    </div>
                    {result.usedInfrequentCompound ? (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
                        {RARE_NOTE}
                      </div>
                    ) : null}
                  </div>

                  <div className="mt-6 flex flex-wrap gap-2">
                    <Can permission="insights">
                      <Button asChild variant="outline" size="sm">
                        <Link to="/deal-check">Deal check</Link>
                      </Button>
                    </Can>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const payload = {
                          result,
                          whatIf: whatIfRows.length > 0 ? whatIfRows : undefined,
                          createdAt: new Date().toISOString(),
                        };
                        storeReport(payload);
                        logActivity("report", `${result.input.region} · ${result.input.city}`);
                        navigate("/report", { state: payload });
                      }}
                    >
                      Print report
                    </Button>
                    <Can permission="save_estimates">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={saved}
                        onClick={() => {
                          saveEstimate(result);
                          setSaved(true);
                          logActivity("save estimate", `${result.input.region} · ${result.input.city}`);
                        }}
                      >
                        {saved ? "Saved" : "Save"}
                      </Button>
                    </Can>
                    <Can permission="export">
                      <Button type="button" variant="outline" size="sm" onClick={() => exportEstimate(result)}>
                        Export estimate
                      </Button>
                    </Can>
                  </div>

                  <p className="mt-6 text-xs text-muted-foreground">{STANDARD_DISCLAIMER}</p>
                </article>

                <section className="rounded-xl border bg-white p-6" aria-live="polite">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold">What drives this price?</h2>
                    <span className="text-xs text-muted-foreground">
                      {formatInteger(result.segmentListings)} comparable listings
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Model estimate changes for this property, sorted by impact.
                  </p>

                  {whatIfStatus === "loading" ? (
                    <div className="mt-4 space-y-3" aria-busy="true">
                      {Array.from({ length: 4 }, (_, index) => (
                        <Skeleton key={index} className="h-16 w-full rounded-xl" />
                      ))}
                    </div>
                  ) : whatIfStatus === "error" ? (
                    <div className="mt-4">
                      <FormBanner variant="error" title="Couldn’t run the what-if comparison">
                        Try estimating this property again.
                      </FormBanner>
                    </div>
                  ) : whatIfRows.length === 0 ? (
                    <p className="mt-4 rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
                      No what-if results are available.
                    </p>
                  ) : (
                    <div className="mt-4 divide-y rounded-xl border">
                      {whatIfRows.map((row) => (
                        <div key={row.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <p className="text-sm font-medium">{row.label}</p>
                            <p className="mt-1 text-xs text-muted-foreground">{whatIfSentence(row)}</p>
                          </div>
                          <p
                            className={
                              row.deltaEgp >= 0
                                ? "shrink-0 text-sm font-semibold tabular-nums text-emerald-600"
                                : "shrink-0 text-sm font-semibold tabular-nums text-red-600"
                            }
                          >
                            {row.deltaEgp >= 0 ? "+" : "−"}
                            {formatCompactEgp(Math.abs(row.deltaEgp))}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="mt-4 text-xs text-muted-foreground">{STANDARD_DISCLAIMER}</p>
                </section>
              </>
            ) : (
              <div className="rounded-xl border bg-white p-6" role="status">
                <div className="flex flex-col items-center py-16 text-center">
                  <Sparkles className="size-6 text-primary" aria-hidden />
                  <p className="mt-3 text-sm font-medium">Enter property details to estimate a price.</p>
                  <p className="mt-1 text-xs text-muted-foreground">Results appear here after a successful run.</p>
                </div>
                <p className="text-xs text-muted-foreground">{STANDARD_DISCLAIMER}</p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
