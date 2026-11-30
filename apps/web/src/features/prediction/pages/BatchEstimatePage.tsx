import { useRef, useState, type ChangeEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { FormBanner } from "@/components/feedback/FormBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { logActivity } from "@/features/activity/log";
import { Can } from "@/features/auth/permissions";
import {
  BATCH_CHUNK_SIZE,
  BATCH_ROW_LIMIT,
  CSV_HEADERS,
  buildCsvTemplate,
  buildResultsCsv,
  parseCsvRows,
  validateCsvRows,
  type CsvRowError,
  type CsvValidationResult,
} from "@/features/insights/csv";
import { STANDARD_DISCLAIMER } from "@/features/insights/tools";
import { formatCompactEgp, formatInteger } from "@/features/prediction/format";
import { getModelOptions, predictPrice } from "@/features/prediction/service";
import type { PredictionResult } from "@/features/prediction/types";

type Status = "idle" | "parsing" | "running" | "done" | "error";

function downloadCsv(csv: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function BatchEstimatePage() {
  const optionsQuery = useQuery({ queryKey: ["model-options"], queryFn: getModelOptions, staleTime: Infinity });
  const fileInput = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [validation, setValidation] = useState<CsvValidationResult | null>(null);
  const [results, setResults] = useState<PredictionResult[]>([]);
  const [progress, setProgress] = useState(0);

  const options = optionsQuery.data;
  const total = validation?.inputs.length ?? 0;
  const canRun = Boolean(options && validation && total > 0 && parseErrors.length === 0 && status !== "running");

  async function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !options) return;
    setStatus("parsing");
    setError(null);
    setResults([]);
    setProgress(0);
    setParseErrors([]);
    setValidation(null);
    try {
      const parsed = parseCsvRows(await file.text());
      setParseErrors(parsed.errors);
      setValidation(parsed.errors.length === 0 ? validateCsvRows(parsed.rows, options) : null);
      setStatus("idle");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not read this CSV file.");
      setStatus("error");
    }
  }

  async function onRun() {
    if (!validation || total === 0) return;
    setStatus("running");
    setError(null);
    setResults([]);
    setProgress(0);
    try {
      const completed: PredictionResult[] = [];
      for (let index = 0; index < total; index += BATCH_CHUNK_SIZE) {
        const chunk = await Promise.all(validation.inputs.slice(index, index + BATCH_CHUNK_SIZE).map(predictPrice));
        completed.push(...chunk);
        setProgress(completed.length);
      }
      setResults(completed);
      logActivity("batch estimate", `${formatInteger(total)} rows`);
      setStatus("done");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not complete the batch.");
      setStatus("error");
    }
  }

  return (
    <div className="mx-auto w-full px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.14em] text-primary">WORKSPACE</p>
          <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-tight lg:text-[40px]">Batch estimate</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Upload a CSV, validate every row, then estimate up to {formatInteger(BATCH_ROW_LIMIT)} properties.
          </p>
        </div>
        <Button
          variant="outline"
          disabled={!options}
          onClick={() => downloadCsv(buildCsvTemplate(), "geotrend-batch-template.csv")}
        >
          Download template
        </Button>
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
      ) : !options ? (
        <div className="mt-8 rounded-xl border bg-white p-6" aria-busy>Loading batch options…</div>
      ) : (
        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
          <section className="rounded-xl border bg-white p-6">
            <h2 className="text-lg font-semibold">CSV file</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Use the template columns. Payment values: {options.pay.join(", ")}.
            </p>
            <div className="mt-5 space-y-2">
              <label htmlFor="batch-file" className="text-sm font-medium">Choose CSV</label>
              <Input
                id="batch-file"
                ref={fileInput}
                type="file"
                accept=".csv,text/csv"
                onChange={(event) => void onFileChange(event)}
                className="h-auto rounded-lg border border-slate-300 bg-white p-2 text-xs"
              />
            </div>
            <Button className="mt-5 h-11 w-full rounded-lg" disabled={!canRun} onClick={() => void onRun()}>
              {status === "running" ? `Estimating ${formatInteger(progress)} / ${formatInteger(total)}` : "Run estimates"}
            </Button>
            {status === "running" ? (
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-secondary" aria-label="Batch progress">
                <div className="h-full bg-primary transition-[width]" style={{ width: `${total ? (progress / total) * 100 : 0}%` }} />
              </div>
            ) : null}
            <details className="mt-5 rounded-lg bg-secondary/60 p-4 text-xs">
              <summary className="cursor-pointer font-medium">Required columns</summary>
              <p className="mt-2 break-words font-mono leading-6">{CSV_HEADERS.join(", ")}</p>
            </details>
            <p className="mt-4 text-xs text-muted-foreground">{STANDARD_DISCLAIMER}</p>
          </section>

          <div className="space-y-6">
            {error ? (
              <FormBanner variant="error" title="Batch run failed">
                {error}
              </FormBanner>
            ) : null}
            {parseErrors.length > 0 ? (
              <FormBanner variant="error" title="CSV parsing failed">
                <ul className="list-inside list-disc space-y-1">
                  {parseErrors.map((message) => <li key={message}>{message}</li>)}
                </ul>
              </FormBanner>
            ) : null}
            {validation?.tooManyRows ? (
              <FormBanner variant="warning" title={`Row limit applied`}>
                Only the first {formatInteger(BATCH_ROW_LIMIT)} rows are processed.
              </FormBanner>
            ) : null}
            {validation && validation.errors.length > 0 ? (
              <section className="rounded-xl border bg-white p-6">
                <h2 className="text-lg font-semibold">Row validation errors</h2>
                <p className="mt-1 text-xs text-muted-foreground">Invalid rows are skipped.</p>
                <div className="mt-4 max-h-64 overflow-auto">
                  <ul className="space-y-3 text-sm">
                    {validation.errors.map((rowError: CsvRowError) => (
                      <li key={rowError.row} className="rounded-lg border p-3">
                        <p className="font-medium">Row {formatInteger(rowError.row)}</p>
                        <ul className="mt-1 list-inside list-disc text-xs text-muted-foreground">
                          {rowError.messages.map((message) => <li key={message}>{message}</li>)}
                        </ul>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            ) : null}
            {status === "idle" && !validation ? (
              <section className="rounded-xl border bg-white p-6 text-center text-sm text-muted-foreground" role="status">
                Choose a CSV file to validate rows and run estimates.
              </section>
            ) : null}
            {status === "done" ? (
              <section className="rounded-xl border bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold">Results</h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatInteger(results.length)} estimates from valid rows
                    </p>
                  </div>
                  <Can permission="export">
                    <Button
                      variant="outline"
                      onClick={() => {
                        downloadCsv(buildResultsCsv(results), "geotrend-batch-results.csv");
                        logActivity("export", "Batch results CSV");
                      }}
                    >
                      Download results
                    </Button>
                  </Can>
                </div>
                <div className="mt-4 max-h-[520px] overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Region</TableHead>
                        <TableHead>City</TableHead>
                        <TableHead>Size</TableHead>
                        <TableHead className="text-right">Estimate</TableHead>
                        <TableHead className="text-right">Sample</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {results.map((result, index) => (
                        <TableRow key={`${index}-${result.input.city}-${result.input.sizeSqm}`}>
                          <TableCell>{result.input.region}</TableCell>
                          <TableCell>{result.input.city}</TableCell>
                          <TableCell className="tabular-nums">{formatInteger(result.input.sizeSqm)} m²</TableCell>
                          <TableCell className="text-right font-medium tabular-nums">{formatCompactEgp(result.price)}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatInteger(result.segmentListings)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <p className="mt-4 text-xs text-muted-foreground">{STANDARD_DISCLAIMER}</p>
              </section>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
