import { useEffect, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { FormBanner } from "@/components/feedback/FormBanner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { logActivity } from "@/features/activity/log";
import { STANDARD_DISCLAIMER, compareRegions } from "@/features/insights/tools";
import { formatEgp, formatInteger, formatPercent } from "@/features/prediction/format";
import { getModelOptions } from "@/features/prediction/service";

interface CompareFilters {
  regions: string[];
  type?: string;
}

export function ComparePage() {
  const optionsQuery = useQuery({ queryKey: ["model-options"], queryFn: getModelOptions, staleTime: Infinity });
  const [selectedRegions, setSelectedRegions] = useState<string[]>([]);
  const [type, setType] = useState("");
  const [filters, setFilters] = useState<CompareFilters | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const compareQuery = useQuery({
    queryKey: ["compare", filters?.regions, filters?.type],
    queryFn: () => compareRegions(filters?.regions ?? [], filters?.type),
    enabled: Boolean(filters),
  });

  useEffect(() => {
    const options = optionsQuery.data;
    if (!options) return;
    setSelectedRegions(options.regions.slice(0, 2));
  }, [optionsQuery.data]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const regions = selectedRegions.filter(Boolean);
    if (new Set(regions).size !== regions.length || regions.length < 2 || regions.length > 3) {
      setInputError("Pick 2 or 3 distinct regions.");
      return;
    }
    setInputError(null);
    setFilters({ regions, type: type || undefined });
    logActivity("compare regions", `${regions.join(" vs ")}${type ? ` · ${type}` : ""}`);
  }

  const rows = compareQuery.data?.rows ?? [];

  return (
    <div className="mx-auto w-full px-4 py-8 sm:px-6 lg:px-8">
      <header>
        <p className="text-xs font-medium tracking-[0.14em] text-primary">INSIGHTS</p>
        <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-tight lg:text-[40px]">Compare regions</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Compare median asking price per m² and listing sample size across regions.
        </p>
      </header>

      {optionsQuery.isError ? (
        <div className="mt-8">
          <FormBanner
            variant="error"
            title="Couldn’t load regions"
            action={<Button variant="outline" size="sm" onClick={() => void optionsQuery.refetch()}>Retry</Button>}
          >
            {optionsQuery.error instanceof Error ? optionsQuery.error.message : "Please try again."}
          </FormBanner>
        </div>
      ) : optionsQuery.isPending || !optionsQuery.data || selectedRegions.length === 0 ? (
        <div className="mt-8 grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]" aria-busy>
          <Skeleton className="h-[340px] rounded-xl" />
          <Skeleton className="h-[420px] rounded-xl" />
        </div>
      ) : (
        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
          <form onSubmit={onSubmit} className="rounded-xl border bg-white p-6">
            {[0, 1, 2].map((index) => (
              <div key={index} className={index === 0 ? "space-y-2" : "mt-5 space-y-2"}>
                <Label htmlFor={`compare-region-${index}`}>
                  Region {index + 1}{index === 2 ? " (optional)" : ""}
                </Label>
                <Select
                  value={selectedRegions[index] || "none"}
                  onValueChange={(value) =>
                    setSelectedRegions((current) => {
                      const next = [...current];
                      while (next.length <= index) next.push("");
                      next[index] = value === "none" ? "" : value;
                      return next;
                    })
                  }
                >
                  <SelectTrigger id={`compare-region-${index}`} className="h-11 rounded-lg border border-slate-300 bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {optionsQuery.data.regions.map((region) => (
                      <SelectItem key={region} value={region}>{region}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
            <div className="mt-5 space-y-2">
              <Label htmlFor="compare-type">Property type (optional)</Label>
              <Select value={type || "all"} onValueChange={(value) => setType(value === "all" ? "" : value)}>
                <SelectTrigger id="compare-type" className="h-11 rounded-lg border border-slate-300 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {optionsQuery.data.types.map((option) => (
                    <SelectItem key={option} value={option}>{option}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {inputError ? <p className="mt-4 text-xs text-red-600">{inputError}</p> : null}
            <Button type="submit" className="mt-6 h-11 w-full rounded-lg">Compare</Button>
            <p className="mt-4 text-xs text-muted-foreground">{STANDARD_DISCLAIMER}</p>
          </form>

          <div className="space-y-6">
            {compareQuery.isError ? (
              <FormBanner
                variant="error"
                title="Couldn’t compare these regions"
                action={<Button variant="outline" size="sm" onClick={() => void compareQuery.refetch()}>Retry</Button>}
              >
                {compareQuery.error instanceof Error ? compareQuery.error.message : "Please try again."}
              </FormBanner>
            ) : compareQuery.isFetching || !filters ? (
              <div className="rounded-xl border bg-white p-6" aria-busy>
                <Skeleton className="h-6 w-56" />
                <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {Array.from({ length: 3 }, (_, index) => (
                    <Skeleton key={index} className="h-[160px] rounded-xl" />
                  ))}
                </div>
              </div>
            ) : rows.length === 0 ? (
              <div className="rounded-xl border bg-white p-6 text-sm text-muted-foreground" role="status">
                No segment data is available for this comparison.
              </div>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {rows.map((row, index) => (
                    <div key={row.region} className="rounded-xl border bg-white p-6">
                      <p className="text-xs font-medium tracking-[0.14em] text-primary">REGION {index + 1}</p>
                      <h2 className="mt-2 text-xl font-semibold">{row.region}</h2>
                      <p className="mt-4 text-2xl font-semibold tabular-nums">{formatEgp(row.medianPerSqm)}/m²</p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        {formatInteger(row.listings)} listings · {formatPercent(row.percentDifference)} vs first region
                      </p>
                    </div>
                  ))}
                </div>

                <section className="rounded-xl border bg-white p-6">
                  <h2 className="text-lg font-semibold">Median asking price per m²</h2>
                  <p className="mt-1 text-xs text-muted-foreground">{compareQuery.data?.note}</p>
                  <div className="mt-4 h-[320px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={rows} margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="region" tick={{ fontSize: 11 }} />
                        <YAxis tickFormatter={(value: number) => formatEgp(value)} width={104} tick={{ fontSize: 11 }} />
                        <Tooltip
                          formatter={(value, _name, item) => [
                            formatEgp(Number(value)),
                            `${formatInteger(item.payload.listings)} listings`,
                          ]}
                        />
                        <Bar dataKey="medianPerSqm" fill="#4F46E5" radius={[6, 6, 0, 0]} name="Median / m²" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="mt-4 text-xs text-muted-foreground">
                    {compareQuery.data?.unit} · {STANDARD_DISCLAIMER}
                  </p>
                </section>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
