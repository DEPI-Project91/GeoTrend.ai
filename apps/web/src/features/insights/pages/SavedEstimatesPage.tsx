import { Link, useNavigate } from "react-router";
import { Bookmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Can as PermissionGate } from "@/features/auth/permissions";
import { logActivity } from "@/features/activity/log";
import { buildResultsCsv } from "@/features/insights/csv";
import { describeInput } from "@/features/insights/describeInput";
import { storeReport } from "@/features/insights/report";
import { deleteSavedEstimate, useSavedEstimates } from "@/features/insights/savedEstimates";
import { STANDARD_DISCLAIMER } from "@/features/insights/tools";
import { formatCompactEgp, formatInteger } from "@/features/prediction/format";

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

export function SavedEstimatesPage() {
  const estimates = useSavedEstimates();
  const navigate = useNavigate();

  return (
    <div className="mx-auto w-full px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.14em] text-primary">WORKSPACE</p>
          <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-tight lg:text-[40px]">Saved estimates</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Estimates saved in this browser, newest first.
          </p>
        </div>
        {estimates.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            <PermissionGate permission="export">
              <Button
                variant="outline"
                onClick={() => {
                  downloadCsv(buildResultsCsv(estimates.map((estimate) => estimate.result)), "geotrend-saved-estimates.csv");
                  logActivity("export", "Saved estimates CSV");
                }}
              >
                Export CSV
              </Button>
            </PermissionGate>
            <Button asChild>
              <Link to="/predict">New estimate</Link>
            </Button>
          </div>
        ) : null}
      </header>

      {estimates.length === 0 ? (
        <section className="mt-8 rounded-xl border bg-white p-6 text-center">
          <div className="flex flex-col items-center py-16">
            <Bookmark className="size-6 text-primary" aria-hidden />
            <h2 className="mt-3 text-xl font-semibold">No saved estimates yet</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Save a prediction from the Predict or Deal check page to collect it here.
            </p>
            <Button asChild className="mt-5">
              <Link to="/predict">Run an estimate</Link>
            </Button>
          </div>
        </section>
      ) : (
        <section className="mt-8 rounded-xl border bg-white p-4 sm:p-6">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Property</TableHead>
                  <TableHead className="text-right">Estimate</TableHead>
                  <TableHead className="text-right">Sample</TableHead>
                  <TableHead>Saved</TableHead>
                  <TableHead><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {estimates.map((estimate) => (
                  <TableRow key={estimate.id}>
                    <TableCell>
                      <p className="font-medium">{estimate.result.input.region} · {estimate.result.input.city}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{describeInput(estimate.result)}</p>
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatCompactEgp(estimate.result.price)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInteger(estimate.result.segmentListings)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {new Date(estimate.savedAt).toLocaleString()}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap justify-end gap-2">
                        <PermissionGate permission="predict">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              const payload = {
                                result: estimate.result,
                                createdAt: estimate.savedAt,
                              };
                              storeReport(payload);
                              logActivity("report", `${estimate.result.input.region} · ${estimate.result.input.city}`);
                              navigate("/report", { state: payload });
                            }}
                          >
                            Report
                          </Button>
                        </PermissionGate>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            if (!window.confirm("Delete this saved estimate?")) return;
                            deleteSavedEstimate(estimate.id);
                            logActivity("delete estimate", `${estimate.result.input.region} · ${estimate.result.input.city}`);
                          }}
                        >
                          Delete
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">{STANDARD_DISCLAIMER}</p>
        </section>
      )}
    </div>
  );
}
