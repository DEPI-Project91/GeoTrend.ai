import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FormBanner } from "@/components/feedback/FormBanner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { logActivity } from "@/features/activity/log";
import { Can } from "@/features/auth/permissions";
import { describeInput } from "@/features/insights/describeInput";
import { saveEstimate } from "@/features/insights/savedEstimates";
import { STANDARD_DISCLAIMER, dealCheck, type DealCheckResult } from "@/features/insights/tools";
import { formatCompactEgp, formatEgp, formatInteger, formatPercent } from "@/features/prediction/format";
import { PropertyForm, PropertyFormSkeleton } from "@/features/prediction/components/PropertyForm";
import { usePredictionDraft } from "@/features/prediction/hooks/usePredictionDraft";
import type { PredictionInput } from "@/features/prediction/schema";
import { getModelOptions } from "@/features/prediction/service";

type Status = "idle" | "loading" | "success" | "error";

export function DealCheckPage() {
  const optionsQuery = useQuery({ queryKey: ["model-options"], queryFn: getModelOptions, staleTime: Infinity });
  const [draft, setDraft] = usePredictionDraft(optionsQuery.data);
  const [askingPrice, setAskingPrice] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [result, setResult] = useState<DealCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const options = optionsQuery.data;

  async function onSubmit(input: PredictionInput) {
    const asking = Number(askingPrice.replace(/,/g, "").trim());
    if (!Number.isFinite(asking) || asking <= 0) {
      setError("Enter a positive asking price in EGP.");
      setStatus("error");
      return;
    }

    setError(null);
    setResult(null);
    setSaved(false);
    setStatus("loading");
    try {
      const checked = await dealCheck(input, asking);
      setResult(checked);
      logActivity("deal check", `${input.region} · ${input.city}`);
      setStatus("success");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not check the asking price.");
      setStatus("error");
    }
  }

  const rangeSpan = result ? Math.max(result.prediction.high - result.prediction.low, 1) : 1;
  const markerPosition = result
    ? Math.min(100, Math.max(0, ((result.askingPrice - result.prediction.low) / rangeSpan) * 100))
    : 0;

  return (
    <div className="mx-auto w-full px-4 py-8 sm:px-6 lg:px-8">
      <header>
        <p className="text-xs font-medium tracking-[0.14em] text-primary">INSIGHTS</p>
        <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-tight lg:text-[40px]">Deal check</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Compare an asking price with the model estimate and its 80% range.
        </p>
      </header>

      {optionsQuery.isError ? (
        <div className="mt-8">
          <FormBanner
            variant="error"
            title="Couldn’t load the model"
            action={<Button variant="outline" size="sm" onClick={() => void optionsQuery.refetch()}>Retry</Button>}
          >
            {optionsQuery.error instanceof Error ? optionsQuery.error.message : "Please try again."}
          </FormBanner>
        </div>
      ) : optionsQuery.isPending || !options || !draft ? (
        <div className="mt-8 grid items-start gap-6 lg:grid-cols-2" aria-busy="true" aria-label="Loading deal check form">
          <PropertyFormSkeleton />
          <Skeleton className="h-[420px] rounded-xl" />
        </div>
      ) : (
        <div className="mt-8 grid items-start gap-6 lg:grid-cols-2">
          <PropertyForm
            options={options}
            draft={draft}
            onChange={setDraft}
            onSubmit={onSubmit}
            loading={status === "loading"}
            submitLabel="Check asking price"
            footerHint="Model estimate · 80% range"
          >
            <div className="mt-6 border-t pt-6">
              <div className="space-y-2">
                <Label htmlFor="asking-price">Asking price (EGP)</Label>
                <Input
                  id="asking-price"
                  type="number"
                  min={1}
                  step="any"
                  inputMode="decimal"
                  required
                  placeholder="e.g. 2500000"
                  value={askingPrice}
                  onChange={(event) => setAskingPrice(event.target.value)}
                  className="h-11 rounded-lg border border-slate-300 bg-white focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                />
              </div>
            </div>
          </PropertyForm>

          <section aria-live="polite" className="space-y-4">
            {status === "loading" ? (
              <div className="rounded-xl border bg-white p-6" aria-busy>
                <Skeleton className="h-6 w-2/3" />
                <Skeleton className="mt-4 h-24 w-full rounded-xl" />
                <Skeleton className="mt-4 h-16 w-full rounded-xl" />
              </div>
            ) : error ? (
              <FormBanner variant="error" title="Couldn’t check this deal">
                {error} Adjust the details and try again.
              </FormBanner>
            ) : result ? (
              <article className="rounded-xl border bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-xl font-semibold">{result.badge}</h2>
                  <Badge variant={result.badge === "Within range" ? "secondary" : "outline"}>{result.badge}</Badge>
                </div>
                <p className="mt-2 text-sm font-medium">{result.verdict}</p>
                <p className="mt-1 break-words text-xs text-muted-foreground">{describeInput(result.prediction)}</p>

                <div className="mt-6 space-y-3">
                  <div className="rounded-xl bg-secondary/60 p-5">
                    <p className="text-xs text-muted-foreground">Predicted price</p>
                    <p className="mt-2 text-3xl font-semibold tabular-nums">{formatCompactEgp(result.prediction.price)}</p>
                  </div>
                  <div className="rounded-xl border p-4">
                    <p className="text-xs text-muted-foreground">80% range</p>
                    <p className="mt-1 text-lg font-semibold tabular-nums">
                      {formatCompactEgp(result.prediction.low)} – {formatCompactEgp(result.prediction.high)}
                    </p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border p-4">
                      <p className="text-xs text-muted-foreground">Asking price</p>
                      <p className="mt-1 text-lg font-semibold tabular-nums">{formatCompactEgp(result.askingPrice)}</p>
                    </div>
                    <div className="rounded-xl border p-4">
                      <p className="text-xs text-muted-foreground">Asking / predicted</p>
                      <p className="mt-1 text-lg font-semibold tabular-nums">{result.ratio.toFixed(2)}×</p>
                    </div>
                  </div>
                </div>

                <div className="mt-6">
                  <div className="h-3 w-full overflow-hidden rounded-full bg-secondary">
                    <div className="relative h-full w-full">
                      <div className="absolute inset-y-0 left-0 right-0 bg-emerald-200" />
                      <div
                        className="absolute -top-1 size-5 rounded-full border-2 border-white bg-primary shadow"
                        style={{ left: `calc(${markerPosition}% - 10px)` }}
                        aria-label="Asking price position in the 80% range"
                      />
                    </div>
                  </div>
                  <div className="mt-2 flex justify-between text-xs text-muted-foreground">
                    <span>Low {formatCompactEgp(result.prediction.low)}</span>
                    <span>High {formatCompactEgp(result.prediction.high)}</span>
                  </div>
                  {result.outsideDirection ? (
                    <p className="mt-2 text-xs font-medium text-amber-700">
                      {formatPercent(result.outsidePercent)} {result.outsideDirection} the expected range.
                    </p>
                  ) : null}
                </div>

                <p className="mt-4 text-xs text-muted-foreground">
                  Sample: {formatInteger(result.sampleSize)} {result.sampleSize === 1 ? "listing" : "listings"} ·{" "}
                  {formatEgp(result.prediction.pricePerSqm)}/m² estimate
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Can permission="save_estimates">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={saved}
                      onClick={() => {
                        saveEstimate(result.prediction);
                        setSaved(true);
                        logActivity("save estimate", `${result.prediction.input.region} · ${result.prediction.input.city}`);
                      }}
                    >
                      {saved ? "Saved" : "Save"}
                    </Button>
                  </Can>
                </div>
                <p className="mt-6 text-xs text-muted-foreground">{STANDARD_DISCLAIMER}</p>
              </article>
            ) : (
              <div className="rounded-xl border bg-white p-6" role="status">
                <div className="flex flex-col items-center py-16 text-center">
                  <p className="text-sm font-medium">Enter property details and an asking price.</p>
                  <p className="mt-1 text-xs text-muted-foreground">The comparison appears here after a successful run.</p>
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
