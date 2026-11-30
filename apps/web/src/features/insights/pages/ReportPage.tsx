import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { logActivity } from "@/features/activity/log";
import { readStoredReport, storeReport, type ReportPayload } from "@/features/insights/report";
import { STANDARD_DISCLAIMER, whatIf, type WhatIfRow } from "@/features/insights/tools";
import { formatCompactEgp, formatEgp, formatInteger, formatPercent } from "@/features/prediction/format";
import { FLAG_LABELS } from "@/features/prediction/schema";

export function ReportPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as Partial<ReportPayload> | null;
  const payload = useMemo<ReportPayload | null>(() => {
    if (state?.result) {
      return {
        result: state.result,
        whatIf: state.whatIf,
        createdAt: state.createdAt ?? new Date().toISOString(),
      };
    }
    return readStoredReport();
  }, [state]);

  useEffect(() => {
    if (payload) storeReport(payload);
  }, [payload]);

  const whatIfQuery = useQuery({
    queryKey: ["report-what-if", payload ? JSON.stringify(payload.result.input) : null],
    queryFn: () => whatIf(payload!.result.input),
    enabled: Boolean(payload && (!payload.whatIf || payload.whatIf.length === 0)),
  });

  if (!payload) {
    return (
      <div className="mx-auto w-full px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="text-[28px] font-semibold tracking-tight lg:text-[40px]">Print report</h1>
        <div className="mt-8 rounded-xl border bg-white p-6 text-sm text-muted-foreground" role="status">
          No report is ready. Run an estimate first.
          <div className="mt-4">
            <Button onClick={() => navigate("/predict")}>Go to Predict</Button>
          </div>
        </div>
      </div>
    );
  }

  const { result, createdAt } = payload;
  const whatIfRows: WhatIfRow[] = payload.whatIf?.length ? payload.whatIf : (whatIfQuery.data ?? []);
  const flags = Object.entries(result.input.flags) as [keyof typeof FLAG_LABELS, boolean][];

  return (
    <div className="mx-auto w-full px-4 py-8 sm:px-6 lg:px-8">
      <div className="print-hide flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-[0.14em] text-primary">REPORT</p>
          <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-tight lg:text-[40px]">Print report</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => navigate("/predict")}>Back to Predict</Button>
          <Button
            onClick={() => {
              logActivity("report", `${result.input.region} · ${result.input.city}`);
              window.print();
            }}
          >
            Print / Save as PDF
          </Button>
        </div>
      </div>

      <article className="print-area mt-8 rounded-xl border bg-white p-6 sm:p-10">
        <header className="border-b pb-6">
          <p className="text-xs font-medium tracking-[0.14em] text-primary">GEOTREND AI</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Asking-price estimate report</h2>
          <p className="mt-2 text-sm text-muted-foreground">Generated {new Date(createdAt).toLocaleString()}</p>
        </header>

        <section className="mt-6">
          <h3 className="text-lg font-semibold">Estimate</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border p-5">
              <p className="text-xs text-muted-foreground">Predicted price</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums">{formatCompactEgp(result.price)}</p>
            </div>
            <div className="rounded-xl border p-5">
              <p className="text-xs text-muted-foreground">80% range</p>
              <p className="mt-2 text-lg font-semibold tabular-nums">
                {formatCompactEgp(result.low)} – {formatCompactEgp(result.high)}
              </p>
            </div>
            <div className="rounded-xl border p-5">
              <p className="text-xs text-muted-foreground">Predicted price / m²</p>
              <p className="mt-2 text-lg font-semibold tabular-nums">{formatEgp(result.pricePerSqm)}</p>
            </div>
            <div className="rounded-xl border p-5">
              <p className="text-xs text-muted-foreground">Segment sample</p>
              <p className="mt-2 text-lg font-semibold tabular-nums">
                {formatInteger(result.segmentListings)} {result.segmentListings === 1 ? "listing" : "listings"}
              </p>
            </div>
          </div>
          {result.usedInfrequentCompound ? (
            <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
              This compound is infrequent in the listing data, so the segment fallback was used.
            </p>
          ) : null}
        </section>

        <section className="mt-8 break-inside-avoid">
          <h3 className="text-lg font-semibold">Assumptions</h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[480px] border-collapse text-sm">
              <tbody>
                {[
                  ["Type", result.input.type],
                  ["Region", result.input.region],
                  ["City", result.input.city],
                  ["Sub-area", result.input.subArea],
                  ["Compound", result.input.compound || "Not specified"],
                  ["Size", `${formatInteger(result.input.sizeSqm)} m²`],
                  ["Bedrooms", formatInteger(result.input.bedrooms)],
                  ["Bathrooms", formatInteger(result.input.bathrooms)],
                  ["Payment", result.input.paymentMethod],
                  ["Model source", result.source],
                ].map(([label, value]) => (
                  <tr key={label} className="border-b">
                    <th scope="row" className="w-48 py-2 text-start font-medium text-muted-foreground">{label}</th>
                    <td className="py-2 text-start">{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {flags.map(([key, enabled]) => (
              <span
                key={key}
                className={`rounded-full border px-3 py-1 text-xs ${enabled ? "border-primary bg-secondary text-primary" : "text-muted-foreground"}`}
              >
                {FLAG_LABELS[key]}: {enabled ? "Yes" : "No"}
              </span>
            ))}
          </div>
        </section>

        <section className="mt-8 break-inside-avoid">
          <h3 className="text-lg font-semibold">What-if scenarios</h3>
          {whatIfQuery.isFetching ? (
            <Skeleton className="mt-4 h-48 w-full rounded-xl" />
          ) : whatIfRows.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">No what-if scenarios are available for this report.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-sm">
                <thead>
                  <tr className="border-b text-start">
                    <th scope="col" className="py-2 text-start font-medium text-muted-foreground">Change</th>
                    <th scope="col" className="py-2 text-end font-medium text-muted-foreground">Estimate</th>
                    <th scope="col" className="py-2 text-end font-medium text-muted-foreground">Delta</th>
                    <th scope="col" className="py-2 text-end font-medium text-muted-foreground">Sample</th>
                  </tr>
                </thead>
                <tbody>
                  {whatIfRows.map((row) => (
                    <tr key={row.id} className="border-b">
                      <td className="py-2 text-start">{row.label}</td>
                      <td className="py-2 text-end tabular-nums">{formatCompactEgp(row.price)}</td>
                      <td className={`py-2 text-end tabular-nums ${row.deltaEgp >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                        {row.deltaEgp >= 0 ? "+" : "−"}
                        {formatCompactEgp(Math.abs(row.deltaEgp))} ({formatPercent(Math.abs(row.deltaPercent))})
                      </td>
                      <td className="py-2 text-end tabular-nums">{formatInteger(row.sampleSize)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <footer className="mt-8 border-t pt-6 text-xs text-muted-foreground">
          <p>{STANDARD_DISCLAIMER}</p>
          <p className="mt-1">All figures above come from the listing model and segment data in this browser.</p>
        </footer>
      </article>
    </div>
  );
}
