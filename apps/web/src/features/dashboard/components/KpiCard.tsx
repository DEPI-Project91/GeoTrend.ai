import { cn } from "@/components/ui/utils";
import type { Kpi } from "@/features/prediction/types";

export function KpiCard({ kpi, className }: { kpi: Kpi; className?: string }) {
  const toneClass =
    kpi.tone === "neutral"
      ? "text-muted-foreground"
      : kpi.tone === "negative" || !kpi.positive
        ? "text-red-600"
        : "text-emerald-600";

  return (
    <div className={cn("rounded-xl border bg-white p-6", className)}>
      <p className="text-sm text-muted-foreground">{kpi.label}</p>
      <p className="mt-4 text-[28px] font-semibold leading-none tracking-tight">{kpi.value}</p>
      <p className={cn("mt-4 text-xs font-medium", toneClass)}>{kpi.delta}</p>
    </div>
  );
}
