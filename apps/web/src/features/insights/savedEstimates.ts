import { useEffect, useState } from "react";
import type { PredictionResult } from "@/features/prediction/types";

export const SAVED_ESTIMATES_KEY = "geeoai:demo-saved-estimates";
export const SAVED_ESTIMATES_LIMIT = 50;
const SAVED_ESTIMATES_EVENT = "geeoai:saved-estimates-updated";

export interface SavedEstimate {
  id: string;
  savedAt: string;
  result: PredictionResult;
}

function isSavedEstimate(value: unknown): value is SavedEstimate {
  if (!value || typeof value !== "object") return false;
  const estimate = value as Record<string, unknown>;
  return (
    typeof estimate.id === "string" &&
    typeof estimate.savedAt === "string" &&
    Boolean(estimate.result) &&
    typeof estimate.result === "object"
  );
}

export function createSavedEstimate(result: PredictionResult): SavedEstimate {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    savedAt: new Date().toISOString(),
    result,
  };
}

export function appendSavedEstimate(
  estimates: readonly SavedEstimate[],
  estimate: SavedEstimate,
): SavedEstimate[] {
  return [estimate, ...estimates].slice(0, SAVED_ESTIMATES_LIMIT);
}

export function readSavedEstimates(): SavedEstimate[] {
  try {
    const raw = localStorage.getItem(SAVED_ESTIMATES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isSavedEstimate) : [];
  } catch {
    return [];
  }
}

function writeSavedEstimates(estimates: readonly SavedEstimate[]): void {
  localStorage.setItem(SAVED_ESTIMATES_KEY, JSON.stringify(estimates));
  window.dispatchEvent(new Event(SAVED_ESTIMATES_EVENT));
}

export function saveEstimate(result: PredictionResult): SavedEstimate {
  const estimate = createSavedEstimate(result);
  writeSavedEstimates(appendSavedEstimate(readSavedEstimates(), estimate));
  return estimate;
}

export function deleteSavedEstimate(id: string): void {
  writeSavedEstimates(readSavedEstimates().filter((estimate) => estimate.id !== id));
}

export function subscribeSavedEstimates(listener: () => void): () => void {
  window.addEventListener(SAVED_ESTIMATES_EVENT, listener);
  return () => window.removeEventListener(SAVED_ESTIMATES_EVENT, listener);
}

export function useSavedEstimates(): SavedEstimate[] {
  const [estimates, setEstimates] = useState<SavedEstimate[]>(readSavedEstimates);
  useEffect(() => subscribeSavedEstimates(() => setEstimates(readSavedEstimates())), []);
  return estimates;
}
