import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { FormBanner } from "@/components/feedback/FormBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { logActivity } from "@/features/activity/log";
import { STANDARD_DISCLAIMER, budgetFinder, parseBudgetInput } from "@/features/insights/tools";
import { formatCompactEgp, formatEgp, formatInteger } from "@/features/prediction/format";
import { getModelOptions } from "@/features/prediction/service";

interface BudgetFilters {
  budget: number;
  type?: string;
}

export function BudgetPage() {
  const optionsQuery = useQuery({ queryKey: ["model-options"], queryFn: getModelOptions, staleTime: Infinity });
  const [budgetValue, setBudgetValue] = useState("1m");
  const [type, setType] = useState("");
  const [filters, setFilters] = useState<BudgetFilters | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const budgetQuery = useQuery({
    queryKey: ["budget", filters?.budget, filters?.type],
    queryFn: () => budgetFinder(filters?.budget ?? 0, { type: filters?.type }),
    enabled: Boolean(filters),
  });

  const rows = budgetQuery.data?.rows ?? [];
  const chartHeight = Math.max(200, rows.length * 36);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const budget = parseBudgetInput(budgetValue);
      setInputError(null);
      setFilters({ budget, type: type || undefined });
      logActivity("budget search", `${formatInteger(budget)} EGP · ${type || "all types"}`);
    } catch (caught) {
      setInputError(caught instanceof Error ? caught.message : "Enter a valid budget.");
    }
  }

  return (
    <div className="mx-auto w-full px-4 py-8 sm:px-6 lg:px-8">
      <header>
        <p className="text-xs font-medium tracking-[0.14em] text-primary">INSIGHTS</p>
        <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-tight lg:text-[40px]">Budget finder</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          See how much space a budget could buy across segments with enough listings.
        </p>
      </header>

      {optionsQuery.isError ? (
        <div className="mt-8">
          <FormBanner
            variant="error"
            title="Couldn’t load property types"
            action={<Button variant="outline" size="sm" onClick={() => void optionsQuery.refetch()}>Retry</Button>}
          >
            {optionsQuery.error instanceof Error ? optionsQuery.error.message : "Please try again."}
          </FormBanner>
        </div>
      ) : optionsQuery.isPending || !optionsQuery.data ? (
        <div className="mt-8 grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]" aria-busy>
          <Skeleton className="h-[260px] rounded-xl" />
          <Skeleton className="h-[420px] rounded-xl" />
        </div>
      ) : (
        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
          <form onSubmit={onSubmit} className="rounded-xl border bg-white p-6">
            <div className="space-y-2">
              <Label htmlFor="budget">Budget (EGP)</Label>
              <Input
                id="budget"
                value={budgetValue}
                onChange={(event) => setBudgetValue(event.target.value)}
                placeholder="1.5m"
                required
                className="h-11 rounded-lg border border-slate-300 bg-white"
              />
              <p className="text-xs text-muted-foreground">Use M shorthand, e.g. 1.5m for 1,500,000 EGP.</p>
            </div>
            <div className="mt-5 space-y-2">
              <Label htmlFor="budget-type">Property type (optional)</Label>
              <Select value={type || "all"} onValueChange={(value) => setType(value === "all" ? "" : value)}>
                <SelectTrigger id="budget-type" className="h-11 rounded-lg border border-slate-300 bg-white">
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
            <Button type="submit" className="mt-6 h-11 w-full rounded-lg">Find space</Button>
            <p className="mt-4 text-xs text-muted-foreground">{STANDARD_DISCLAIMER}</p>
          </form>

          <div className="space-y-6">
            {budgetQuery.isError ? (
              <FormBanner
                variant="error"
                title="Couldn’t find affordable space"
                action={<Button variant="outline" size="sm" onClick={() => void budgetQuery.refetch()}>Retry</Button>}
              >
                {budgetQuery.error instanceof Error ? budgetQuery.error.message : "Please try again."}
              </FormBanner>
            ) : budgetQuery.isFetching || !filters ? (
              <div className="rounded-xl border bg-white p-6" aria-busy>
                <Skeleton className="h-6 w-52" />
                <Skeleton className="mt-6 h-[360px] w-full rounded-xl" />
              </div>
            ) : rows.length === 0 ? (
              <div className="rounded-xl border bg-white p-6 text-sm text-muted-foreground" role="status">
                No segments with at least 50 listings match these filters.
              </div>
            ) : (
              <>
                <section className="rounded-xl border bg-white p-6">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-semibold">Affordable sqm by segment</h2>
                      <p className="mt-1 text-xs text-muted-foreground">{budgetQuery.data?.note}</p>
                    </div>
                    <span className="text-sm font-medium tabular-nums">
                      {formatCompactEgp(budgetQuery.data?.budget ?? 0)} budget
                    </span>
                  </div>
                  <div className="mt-4 overflow-x-auto">
                    <div className="min-w-[560px]" style={{ height: chartHeight }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={rows} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
                          <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                          <XAxis type="number" tickFormatter={(value: number) => formatInteger(Math.round(value))} tick={{ fontSize: 11 }} />
                          <YAxis type="category" dataKey={(row) => `${row.region} · ${row.type}`} width={168} tick={{ fontSize: 11 }} interval={0} />
                          <Tooltip
                            formatter={(value, _name, item) => [
                              `${formatInteger(Math.round(Number(value)))} m²`,
                              `${item.payload.region} · ${item.payload.type} · ${formatInteger(item.payload.listings)} listings`,
                            ]}
                          />
                          <Bar dataKey="affordableSqm" fill="#2563eb" radius={[0, 6, 6, 0]} name="Affordable sqm" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                  <p className="mt-4 text-xs text-muted-foreground">{STANDARD_DISCLAIMER}</p>
                </section>

                <section className="rounded-xl border bg-white p-6">
                  <h2 className="text-lg font-semibold">Segment detail</h2>
                  <div className="mt-4 overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Region</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead className="text-right">Median / m²</TableHead>
                          <TableHead className="text-right">Listings</TableHead>
                          <TableHead className="text-right">Affordable sqm</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {rows.map((row) => (
                          <TableRow key={`${row.region}|${row.type}`}>
                            <TableCell className="font-medium">{row.region}</TableCell>
                            <TableCell>{row.type}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatEgp(row.medianPerSqm)}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatInteger(row.listings)}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatInteger(Math.round(row.affordableSqm))}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <p className="mt-4 text-xs text-muted-foreground">{budgetQuery.data?.unit} · {STANDARD_DISCLAIMER}</p>
                </section>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
