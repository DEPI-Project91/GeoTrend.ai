import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { FormBanner } from "@/components/feedback/FormBanner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { clearActivityLog, logActivity } from "@/features/activity/log";
import { useActivityLog } from "@/features/activity/useActivityLog";
import {
  deleteAccount,
  fetchAccounts,
  setAccountRole,
  type Account,
  type LocalAccountRole,
} from "@/features/auth/accountStore";
import { useCan } from "@/features/auth/permissions";
import { formatDate, formatInteger, formatPercent } from "@/features/prediction/format";
import { getFeatureImportance, getModelMetrics } from "@/features/prediction/service";
import type { ModelComparisonRow } from "@/features/prediction/types";
import {
  setFeatureFlag,
  useFeatureFlags,
  type ToggleableFeature,
} from "@/features/settings/featureFlags";

const tooltipStyle = {
  borderRadius: 12,
  borderColor: "#e5e7eb",
  fontSize: 12,
};

function QueryError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <FormBanner
      variant="error"
      title="Could not load data"
      action={
        <Button variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      }
    >
      {message}
    </FormBanner>
  );
}

function EmptyState({ message }: { message: string }) {
  return <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">{message}</div>;
}

function MetricCard({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-xl border bg-white p-6">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-3 text-3xl font-semibold tracking-tight">{value}</p>
      {detail ? <p className="mt-2 text-xs text-muted-foreground">{detail}</p> : null}
    </div>
  );
}

function ChartSkeleton() {
  return <Skeleton className="h-[320px] w-full rounded-xl" />;
}

function formatCreatedAt(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

function UsersTable() {
  const query = useQuery({ queryKey: ["accounts"], queryFn: fetchAccounts, refetchInterval: 15000 });
  const accounts = query.data ?? [];
  const [error, setError] = useState("");

  async function run(action: () => Promise<void>) {
    setError("");
    try {
      await action();
      await query.refetch();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The change could not be saved.");
    }
  }

  function onChangeRole(account: Account, role: LocalAccountRole) {
    void run(async () => {
      await setAccountRole(account.id, role);
      logActivity("change role", `${account.email}: ${account.role} → ${role}`);
    });
  }

  function onDelete(account: Account) {
    if (!window.confirm(`Delete ${account.name} (${account.email})?`)) return;
    void run(async () => {
      await deleteAccount(account.id);
      logActivity("delete account", account.email);
    });
  }

  return (
    <section className="rounded-xl border bg-white p-6">
      <div className="mb-4">
        <h2 className="text-lg font-semibold">Users</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          All registered accounts from every device.
        </p>
      </div>
      {error || query.isError ? <FormBanner variant="error" title={error || "Could not load accounts."} /> : null}
      {accounts.length === 0 ? (
        <EmptyState message="No accounts to show." />
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Last login</TableHead>
                <TableHead className="text-end">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {accounts.map((account) => (
                <TableRow key={account.id}>
                  <TableCell className="font-medium">{account.name}</TableCell>
                  <TableCell className="text-sm">{account.email}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{account.role}</Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {formatCreatedAt(account.createdAt)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {account.lastLogin ? new Date(account.lastLogin).toLocaleString() : "—"}
                  </TableCell>
                  <TableCell>
                    {account.role === "admin" ? null : (
                    <div className="flex items-center justify-end gap-2">
                      <select
                        aria-label={`Change role for ${account.name}`}
                        className="h-9 rounded-md border bg-white px-2 text-sm"
                        value={account.role}
                        onChange={(event) => onChangeRole(account, event.target.value as LocalAccountRole)}
                      >
                        <option value="investor">investor</option>
                        <option value="broker">broker</option>
                        <option value="analyst">analyst</option>
                      </select>
                      <Button variant="destructive" size="sm" onClick={() => onDelete(account)}>
                        Delete
                      </Button>
                    </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}

function ActivityTable() {
  const entries = useActivityLog();
  return (
    <section className="rounded-xl border bg-white p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">Recent activity</h2>
            <Badge variant="outline">Demo: stored in this browser only</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Estimate, insight, export and account events from this browser. The last 200 events are kept.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={clearActivityLog} disabled={entries.length === 0}>
          Clear log
        </Button>
      </div>
      {entries.length === 0 ? (
        <EmptyState message="No activity recorded in this browser yet." />
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Timestamp</TableHead>
                <TableHead>User</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Detail</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="whitespace-nowrap text-xs tabular-nums">
                    {new Date(entry.timestamp).toLocaleString()}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{entry.user}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{entry.action}</Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{entry.detail ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}

function FeatureToggle({
  feature,
  label,
  description,
  checked,
}: {
  feature: ToggleableFeature;
  label: string;
  description: string;
  checked: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-6 border-t py-5 first:border-t-0 first:pt-0">
      <div>
        <Label htmlFor={`feature-${feature}`} className="text-sm font-medium">{label}</Label>
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      </div>
      <Switch
        id={`feature-${feature}`}
        checked={checked}
        onCheckedChange={(enabled) => setFeatureFlag(feature, enabled)}
        aria-label={label}
      />
    </div>
  );
}

function ModelTable({
  models,
  primaryModel,
  bestByCv,
}: {
  models: ModelComparisonRow[];
  primaryModel: string;
  bestByCv: string;
}) {
  return (
    <section className="rounded-xl border bg-white p-6">
      <div className="mb-4">
        <h2 className="text-lg font-semibold">Model comparison</h2>
        <p className="text-sm text-muted-foreground">Test-set results from the modeling notebook.</p>
      </div>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Model</TableHead>
              <TableHead>Type</TableHead>
              <TableHead className="text-right">Median error</TableHead>
              <TableHead className="text-right">Within 10%</TableHead>
              <TableHead className="text-right">Within 20%</TableHead>
              <TableHead className="text-right">R² (log)</TableHead>
              <TableHead className="text-right">CV RMSE (log)</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {models.map((model) => (
              <TableRow key={model.model} className={model.model === primaryModel ? "bg-secondary/50" : undefined}>
                <TableCell className="font-medium">{model.model}</TableCell>
                <TableCell>{model.type}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPercent(model.median_error_pct)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPercent(model.within_10_pct)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPercent(model.within_20_pct)}</TableCell>
                <TableCell className="text-right tabular-nums">{model.r2_log.toFixed(3)}</TableCell>
                <TableCell className="text-right tabular-nums">{model.cv_rmse_log.toFixed(3)}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1.5">
                    {model.model === primaryModel ? <Badge>Used in app</Badge> : null}
                    {model.model === bestByCv ? <Badge variant="outline">CV winner</Badge> : null}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}

export function AdminPage() {
  const metricsQuery = useQuery({ queryKey: ["model-metrics"], queryFn: getModelMetrics });
  const importanceQuery = useQuery({ queryKey: ["feature-importance"], queryFn: getFeatureImportance });

  const metrics = metricsQuery.data;
  const primary = metrics?.models.find((model) => model.model === metrics.primary_model);
  const features = importanceQuery.data?.features ?? [];
  const importanceChartHeight = Math.max(180, features.length * 32);
  const canManageUsers = useCan("manage_users");
  const canViewActivity = useCan("view_activity");
  const canToggleFeatures = useCan("toggle_features");
  const featureFlags = useFeatureFlags();

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium tracking-[0.14em] text-primary">ADMIN</p>
        <h1 className="mt-3 text-[28px] font-semibold tracking-tight lg:text-[40px]">Model and data overview</h1>
        <p className="mt-2 text-sm text-muted-foreground">Evaluation and dataset details from the trained model.</p>
      </div>

      <Tabs defaultValue="model" className="gap-6">
        <TabsList className="h-auto w-full justify-start overflow-x-auto rounded-xl bg-muted p-1 sm:w-fit">
          <TabsTrigger value="model" className="flex-none px-4 py-2">Model</TabsTrigger>
          <TabsTrigger value="data" className="flex-none px-4 py-2">Data</TabsTrigger>
          {canManageUsers ? <TabsTrigger value="users" className="flex-none px-4 py-2">Users</TabsTrigger> : null}
          {canViewActivity ? <TabsTrigger value="activity" className="flex-none px-4 py-2">Activity</TabsTrigger> : null}
          {canToggleFeatures ? <TabsTrigger value="features" className="flex-none px-4 py-2">Features</TabsTrigger> : null}
        </TabsList>

        <TabsContent value="model" className="space-y-6">
          {metricsQuery.isLoading ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                {Array.from({ length: 5 }, (_, index) => (
                  <Skeleton key={index} className="h-[132px] rounded-xl" />
                ))}
              </div>
              <ChartSkeleton />
            </>
          ) : metricsQuery.isError || !metrics ? (
            <QueryError
              message={metricsQuery.error instanceof Error ? metricsQuery.error.message : "Failed to load model metrics."}
              onRetry={() => { void metricsQuery.refetch(); }}
            />
          ) : (
            <>
              {primary ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                  <MetricCard label="Median error" value={formatPercent(primary.median_error_pct)} detail={primary.model} />
                  <MetricCard label="Within 10 percent" value={formatPercent(primary.within_10_pct)} detail={primary.model} />
                  <MetricCard label="Within 20 percent" value={formatPercent(primary.within_20_pct)} detail={primary.model} />
                  <MetricCard label="R² (log)" value={primary.r2_log.toFixed(3)} detail={primary.model} />
                  <MetricCard label="MAE (M EGP)" value={primary.mae_m_egp.toFixed(2)} detail={primary.model} />
                </div>
              ) : (
                <EmptyState message="No metrics are available for the model used in the app." />
              )}

              {metrics.models.length ? (
                <ModelTable models={metrics.models} primaryModel={metrics.primary_model} bestByCv={metrics.best_by_cv} />
              ) : (
                <EmptyState message="No model comparison rows are available." />
              )}

              <div className="grid gap-6 xl:grid-cols-2">
                <section className="rounded-xl border bg-white p-6">
                  <div className="mb-4">
                    <h2 className="text-lg font-semibold">Median error by model</h2>
                    <p className="text-sm text-muted-foreground">Lower is better · test set</p>
                  </div>
                  {metrics.models.length ? (
                    <div className="h-[320px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={metrics.models}
                          layout="vertical"
                          margin={{ top: 8, right: 16, left: 8, bottom: 8 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                          <XAxis type="number" tickFormatter={(value: number) => formatPercent(value)} tick={{ fontSize: 11 }} />
                          <YAxis type="category" dataKey="model" width={144} tick={{ fontSize: 11 }} />
                          <Tooltip
                            contentStyle={tooltipStyle}
                            formatter={(value) => formatPercent(Number(value))}
                          />
                          <Bar dataKey="median_error_pct" fill="#4F46E5" radius={[0, 6, 6, 0]} name="Median error" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <EmptyState message="No median error data available." />
                  )}
                </section>

                <section className="rounded-xl border bg-white p-6">
                  <div className="mb-4">
                    <h2 className="text-lg font-semibold">Error by price group</h2>
                    <p className="text-sm text-muted-foreground">
                      Cheap homes are overestimated and expensive ones are underestimated.
                    </p>
                  </div>
                  {metrics.error_by_price_group.length ? (
                    <div className="h-[320px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart
                          data={metrics.error_by_price_group}
                          margin={{ top: 8, right: 16, left: 8, bottom: 8 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="group" tick={{ fontSize: 11 }} />
                          <YAxis tickFormatter={(value: number) => formatPercent(value)} tick={{ fontSize: 11 }} />
                          <Tooltip
                            contentStyle={tooltipStyle}
                            formatter={(value, name) => [formatPercent(Number(value)), String(name)]}
                          />
                          <Legend wrapperStyle={{ fontSize: 12 }} />
                          <Bar dataKey="median_error_pct" fill="#2563eb" radius={[6, 6, 0, 0]} name="Median error" />
                          <Line type="monotone" dataKey="bias_pct" stroke="#dc2626" strokeWidth={2.5} name="Bias" />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <EmptyState message="No price-group error data available." />
                  )}
                </section>
              </div>

              <section className="rounded-xl border bg-white p-6">
                  <div className="mb-4">
                    <h2 className="text-lg font-semibold">Feature importance</h2>
                    <p className="text-sm text-muted-foreground">Share of tree splits (300 trees)</p>
                  </div>
                  {importanceQuery.isLoading ? (
                    <ChartSkeleton />
                  ) : importanceQuery.isError || !importanceQuery.data ? (
                    <QueryError
                      message={importanceQuery.error instanceof Error ? importanceQuery.error.message : "Failed to load feature importance."}
                      onRetry={() => { void importanceQuery.refetch(); }}
                    />
                  ) : features.length === 0 ? (
                    <EmptyState message="No feature importance data available." />
                  ) : (
                    <div className="w-full" style={{ height: importanceChartHeight }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={features}
                          layout="vertical"
                          margin={{ top: 8, right: 16, left: 8, bottom: 8 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                          <XAxis type="number" tickFormatter={(value: number) => formatPercent(value * 100)} tick={{ fontSize: 11 }} />
                          <YAxis type="category" dataKey="label" width={120} tick={{ fontSize: 11 }} interval={0} />
                          <Tooltip
                            contentStyle={tooltipStyle}
                            formatter={(value, _name, item) => [
                              formatPercent(Number(value) * 100),
                              `${formatInteger(Number(item.payload.splits))} splits`,
                            ]}
                          />
                          <Bar dataKey="share" fill="#7C3AED" radius={[0, 6, 6, 0]} name="Share of tree splits" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
              </section>
            </>
          )}
        </TabsContent>

        <TabsContent value="data" className="space-y-6">
          {metricsQuery.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} className="h-[132px] rounded-xl" />
              ))}
            </div>
          ) : metricsQuery.isError || !metrics ? (
            <QueryError
              message={metricsQuery.error instanceof Error ? metricsQuery.error.message : "Failed to load dataset details."}
              onRetry={() => { void metricsQuery.refetch(); }}
            />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                <MetricCard label="Raw rows" value={formatInteger(metrics.dataset.raw_rows)} />
                <MetricCard label="Clean rows" value={formatInteger(metrics.dataset.clean_rows)} />
                <MetricCard label="Train rows" value={formatInteger(metrics.dataset.train_rows)} />
                <MetricCard label="Test rows" value={formatInteger(metrics.dataset.test_rows)} />
                <MetricCard label="Home groups" value={formatInteger(metrics.dataset.unique_home_groups)} />
              </div>

              <section className="rounded-xl border bg-white p-6">
                <h2 className="text-lg font-semibold">Dataset</h2>
                <p className="mt-1 text-sm text-muted-foreground">Source and preparation from the modeling notebook.</p>
                <dl className="mt-6 grid gap-6 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-muted-foreground">Source</dt>
                    <dd className="mt-1 break-words text-sm font-medium">{metrics.dataset.source}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Collection date</dt>
                    <dd className="mt-1 text-sm font-medium">{formatDate(metrics.dataset.collection_date)}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-muted-foreground">Split method</dt>
                    <dd className="mt-1 text-sm font-medium">{metrics.dataset.split}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-muted-foreground">Price type</dt>
                    <dd className="mt-1 text-sm font-medium">{metrics.dataset.price_type}</dd>
                  </div>
                </dl>
              </section>
            </>
          )}
        </TabsContent>

        {canManageUsers ? (
          <TabsContent value="users" className="space-y-6">
            <UsersTable />
          </TabsContent>
        ) : null}

        {canViewActivity ? (
          <TabsContent value="activity" className="space-y-6">
            <ActivityTable />
          </TabsContent>
        ) : null}

        {canToggleFeatures ? (
          <TabsContent value="features" className="space-y-6">
            <section className="rounded-xl border bg-white p-6">
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold">Features</h2>
                <Badge variant="outline">Demo: stored in this browser only</Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                Turn a feature off to hide it from navigation for everyone using this browser.
              </p>
              <div className="mt-6">
                <FeatureToggle
                  feature="assistant"
                  label="Assistant"
                  description="Show the assistant area in navigation for roles with assistant access."
                  checked={featureFlags.assistant}
                />
                <FeatureToggle
                  feature="batch"
                  label="Batch estimate"
                  description="Show batch estimation in navigation for roles with batch access."
                  checked={featureFlags.batch}
                />
              </div>
            </section>
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  );
}
