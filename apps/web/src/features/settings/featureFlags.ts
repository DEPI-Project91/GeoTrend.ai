import { useEffect, useState } from "react";

export type ToggleableFeature = "assistant" | "batch";

export interface FeatureFlags {
  assistant: boolean;
  batch: boolean;
}

export const FEATURE_STORAGE_KEY = "geeoai:demo-features";
const FEATURE_UPDATE_EVENT = "geeoai:features-updated";

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  assistant: true,
  batch: true,
};

function isFeatureFlags(value: unknown): value is FeatureFlags {
  if (!value || typeof value !== "object") return false;
  const flags = value as Record<string, unknown>;
  return typeof flags.assistant === "boolean" && typeof flags.batch === "boolean";
}

export function readFeatureFlags(): FeatureFlags {
  try {
    const raw = localStorage.getItem(FEATURE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_FEATURE_FLAGS };
    const parsed: unknown = JSON.parse(raw);
    return isFeatureFlags(parsed) ? parsed : { ...DEFAULT_FEATURE_FLAGS };
  } catch {
    return { ...DEFAULT_FEATURE_FLAGS };
  }
}

export function writeFeatureFlags(flags: FeatureFlags): void {
  localStorage.setItem(FEATURE_STORAGE_KEY, JSON.stringify(flags));
  window.dispatchEvent(new Event(FEATURE_UPDATE_EVENT));
}

export function setFeatureFlag(feature: ToggleableFeature, enabled: boolean): void {
  writeFeatureFlags({ ...readFeatureFlags(), [feature]: enabled });
}

export function resetFeatureFlags(): void {
  writeFeatureFlags({ ...DEFAULT_FEATURE_FLAGS });
}

export function isPermissionAvailable(
  permission: string,
  flags: FeatureFlags = readFeatureFlags(),
): boolean {
  if (permission === "assistant") return flags.assistant;
  if (permission === "batch_estimate") return flags.batch;
  return true;
}

export function subscribeFeatureFlags(listener: () => void): () => void {
  window.addEventListener(FEATURE_UPDATE_EVENT, listener);
  return () => window.removeEventListener(FEATURE_UPDATE_EVENT, listener);
}

export function useFeatureFlags(): FeatureFlags {
  const [flags, setFlags] = useState<FeatureFlags>(readFeatureFlags);
  useEffect(() => subscribeFeatureFlags(() => setFlags(readFeatureFlags())), []);
  return flags;
}
