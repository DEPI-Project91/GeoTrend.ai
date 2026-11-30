import type { WhatIfRow } from "@/features/insights/tools";
import type { PredictionResult } from "@/features/prediction/types";

export const REPORT_STORAGE_KEY = "geeoai:demo-report";

export interface ReportPayload {
  result: PredictionResult;
  whatIf?: WhatIfRow[];
  createdAt: string;
}

export function storeReport(payload: ReportPayload): void {
  try {
    sessionStorage.setItem(REPORT_STORAGE_KEY, JSON.stringify(payload));
  } catch {}
}

export function readStoredReport(): ReportPayload | null {
  try {
    const raw = sessionStorage.getItem(REPORT_STORAGE_KEY);
    if (!raw) return null;
    const payload = JSON.parse(raw) as ReportPayload;
    if (!payload?.result || typeof payload.createdAt !== "string") return null;
    return payload;
  } catch {
    return null;
  }
}
