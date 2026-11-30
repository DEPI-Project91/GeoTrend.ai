import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { FormBanner } from "@/components/feedback/FormBanner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { KpiCard } from "@/features/dashboard/components/KpiCard";
import { formatAxisCurrency, formatDate, formatEgp, formatInteger, formatPercent } from "@/features/prediction/format";
import { getModelMetrics, getSegments } from "@/features/prediction/service";
import type { Kpi, ModelComparisonRow, SegmentRow } from "@/features/prediction/types";

const tooltipStyle = {
  borderRadius: 12,
  borderColor: "#e5e7eb",
  fontSize: 12,
};

const MIN_SUMMARY_LISTINGS = 50;
const CHART_ROW_HEIGHT = 28;
const LOW_SAMPLE_NOTE = "few listings, treat with caution";
const LOW_SAMPLE_COLOR = "#BFDBFE";

type RegionChartRow = SegmentRow & { lowSample: boolean };

function largestSegmentByRegion(segments: SegmentRow[]): Map<string, SegmentRow> {
  const byRegion = new Map<string, SegmentRow>();
  for (const segment of segments) {
    const current = byRegion.get(segment.region);
    if (!current || segment.listings > current.listings) byRegion.set(segment.region, segment);
  }
  return byRegion;
}

export function OverviewPage() {
  const metricsQuery = useQuery({ queryKey: ["model-metrics"], queryFn: getModelMetrics });
  const segmentsQuery = useQuery({ queryKey: ["segments"], queryFn: getSegments });

  const isPending = metricsQuery.isPending || segmentsQuery.isPending;
  const hasError = metricsQuery.isError || segmentsQuery.isError;
  const errors = [metricsQuery.error?.message, segmentsQuery.error?.message].filter(
    (message): message is string => Boolean(message),
  );

  const regions = useMemo<RegionChartRow[]>(() => {
    const segments = segmentsQuery.data?.segments ?? [];
    return [...largestSegmentByRegion(segments).values()]
      .map((segment) => ({ ...segment, lowSample: segment.listings < MIN_SUMMARY_LISTINGS }))
      .sort((a, b) => b.median_ppsqm - a.median_ppsqm);
  }, [segmentsQuery.data]);

  const sortedSegments = useMemo(
    () => [...(segmentsQuery.data?.segments ?? [])].sort((a, b) => b.listings - a.listings),
    [segmentsQuery.data],
  );

  const primaryModel: ModelComparisonRow | undefined = useMemo(() => {
    const metrics = metricsQuery.data;
    return metrics?.models.find((model) => model.model === metrics.primary_model);
  }, [metricsQuery.data]);

  const kpis = useMemo<Kpi[]>(() => {
    const metrics = metricsQuery.data;
    if (!metrics) return [];
    const summaryRegions = regions.filter((region) => !region.lowSample);
    const mostExpensive = summaryRegions[0];
    const cheapest = summaryRegions[summaryRegions.length - 1];

    const cards: Kpi[] = [
      {
        id: "listings",
        label: "Listings",
        value: formatInteger(metrics.dataset.clean_rows),
        delta: "Clean rows in dataset",
        positive: true,
      },
      {
        id: "regions",
        label: "Regions",
        value: formatInteger(regions.length),
        delta: "Regions with segments",
        positive: true,
      },
    ];

    if (mostExpensive) {
      cards.push({
        id: "most-expensive",
        label: "Most expensive region",
        value: mostExpensive.region,
        delta: `${formatEgp(mostExpensive.median_ppsqm)}/m² · ${mostExpensive.type} · ${formatInteger(mostExpensive.listings)} listings`,
        positive: true,
      });
    }
    if (cheapest) {
      cards.push({
        id: "cheapest",
        label: "Cheapest region",
        value: cheapest.region,
        delta: `${formatEgp(cheapest.median_ppsqm)}/m² · ${cheapest.type} · ${formatInteger(cheapest.listings)} listings`,
        positive: true,
      });
    }
    if (primaryModel) {
      cards.push({
        id: "median-error",
        label: "Model median error",
        value: formatPercent(primaryModel.median_error_pct),
        delta: primaryModel.model,
        positive: false,
        tone: "neutral",
      });
    }

    return cards;
  }, [metricsQuery.data, primaryModel, regions]);

  const handleRetry = () => {
    void metricsQuery.refetch();
    void segmentsQuery.refetch();
  };

  const chartHeight = Math.max(120, regions.length * CHART_ROW_HEIGHT);
  const hasLowSampleRegions = regions.some((region) => region.lowSample);

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium tracking-[0.14em] text-primary">MARKET OVERVIEW</p>
          <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-tight lg:text-[40px]">
            Market at a glance.
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">Asking-price segments across Egypt</p>
        </div>
        {metricsQuery.data ? (
          <span className="inline-flex w-fit rounded-full border bg-white px-3 py-1 text-xs font-medium text-muted-foreground">
            {formatDate(metricsQuery.data.dataset.collection_date)}
          </span>
        ) : null}
      </div>

      {hasError ? (
        <div className="mt-8">
          <FormBanner
            variant="error"
            title="Couldn’t load the market overview."
            action={
              <Button variant="outline" size="sm" onClick={handleRetry}>
                Retry
              </Button>
            }
          >
            {errors.length ? errors.join(" ") : "Please try again."}
          </FormBanner>
        </div>
      ) : isPending ? (
        <div className="mt-8 space-y-6" aria-busy="true" aria-label="Loading market overview">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-[146px] rounded-xl" />
            ))}
          </div>
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Skeleton className="h-[380px] rounded-xl" />
            <Skeleton className="h-[380px] rounded-xl" />
          </div>
        </div>
      ) : (
        <div className="mt-8 space-y-6">
          <section
            aria-label="Market key performance indicators"
            className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
          >
            {kpis.map((kpi) => (
              <KpiCard key={kpi.id} kpi={kpi} />
            ))}
          </section>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <section className="rounded-xl border bg-white p-6">
              <h2 className="text-xl font-semibold">Median price per m² by region</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Largest-listings property type segment per region · {segmentsQuery.data?.unit}
              </p>
              <div className="mt-4 w-full" style={{ height: chartHeight }}>
                {regions.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={regions}
                      layout="vertical"
                      margin={{ top: 8, right: 16, left: 8, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" tickFormatter={formatAxisCurrency} tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="region" width={160} tick={{ fontSize: 11 }} interval={0} />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(value, _name, item) => [
                          formatEgp(Number(value)),
                          `${String(item.payload.type)} · ${formatInteger(Number(item.payload.listings))} listings${
                            item.payload.lowSample ? ` · ${LOW_SAMPLE_NOTE}` : ""
                          }`,
                        ]}
                      />
                      <Bar
                        dataKey="median_ppsqm"
                        name="Median price per m²"
                        fill="#2563eb"
                        radius={[0, 6, 6, 0]}
                      >
                        {regions.map((region) => (
                          <Cell
                            key={region.region}
                            fill={region.lowSample ? LOW_SAMPLE_COLOR : "#2563eb"}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="flex h-full items-center justify-center text-sm text-muted-foreground">
                    No region segments available.
                  </p>
                )}
              </div>
              {hasLowSampleRegions ? (
                <p className="mt-2 text-xs text-muted-foreground">{LOW_SAMPLE_NOTE}</p>
              ) : null}
            </section>

            <section className="flex flex-col rounded-xl border bg-white p-6">
              <p className="text-xs font-medium tracking-[0.14em] text-primary">DATASET</p>
              <h2 className="mt-3 text-xl font-semibold">Where these numbers come from</h2>
              {metricsQuery.data ? (
                <dl className="mt-6 space-y-5 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Source</dt>
                    <dd className="mt-1 break-words font-medium">{metricsQuery.data.dataset.source}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Collection date</dt>
                    <dd className="mt-1 font-medium">{formatDate(metricsQuery.data.dataset.collection_date)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Price type</dt>
                    <dd className="mt-1 font-medium">{metricsQuery.data.dataset.price_type}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Raw / clean rows</dt>
                    <dd className="mt-1 font-medium tabular-nums">
                      {formatInteger(metricsQuery.data.dataset.raw_rows)} / {formatInteger(metricsQuery.data.dataset.clean_rows)}
                    </dd>
                  </div>
                </dl>
              ) : (
                <Skeleton className="mt-6 h-48 w-full" />
              )}
              <p className="mt-auto pt-6 text-xs text-muted-foreground">
                Statistical estimate from asking prices (Property Finder Egypt, Sept 2025), not a valuation.
              </p>
            </section>
          </div>

          <section className="rounded-xl border bg-white p-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-xl font-semibold">Segments by listings</h2>
                <p className="mt-1 text-xs text-muted-foreground">Region and property type · {segmentsQuery.data?.unit}</p>
              </div>
              {primaryModel ? (
                <span className="text-xs text-muted-foreground">
                  {primaryModel.model} · median error {formatPercent(primaryModel.median_error_pct)}
                </span>
              ) : null}
            </div>
            {sortedSegments.length ? (
              <div className="mt-4 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Region</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead className="text-right">Median price / m²</TableHead>
                      <TableHead className="text-right">Listings</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedSegments.map((segment) => (
                      <TableRow key={`${segment.region}|${segment.type}`}>
                        <TableCell className="font-medium">{segment.region}</TableCell>
                        <TableCell>{segment.type}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatEgp(segment.median_ppsqm)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatInteger(segment.listings)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <p className="py-12 text-center text-sm text-muted-foreground">No segments available.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
