import { useAuthStore } from "@/store/auth";

export const ACTIVITY_STORAGE_KEY = "geeoai:demo-activity";
export const ACTIVITY_LIMIT = 200;
const ACTIVITY_UPDATE_EVENT = "geeoai:activity-updated";

export const ACTIVITY_ACTIONS = [
  "login",
  "estimate",
  "deal check",
  "export",
  "what-if",
  "budget search",
  "compare regions",
  "save estimate",
  "delete estimate",
  "report",
  "batch estimate",
  "assistant",
  "change name",
  "change password",
  "change role",
  "delete account",
] as const;

export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

export interface ActivityEntry {
  id: string;
  timestamp: string;
  user: string;
  action: ActivityAction;
  detail?: string;
}

function isActivityAction(value: unknown): value is ActivityAction {
  return ACTIVITY_ACTIONS.includes(value as ActivityAction);
}

function isActivityEntry(value: unknown): value is ActivityEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === "string" &&
    typeof entry.timestamp === "string" &&
    typeof entry.user === "string" &&
    isActivityAction(entry.action) &&
    (entry.detail === undefined || typeof entry.detail === "string")
  );
}

export function createActivityEntry(
  action: ActivityAction,
  user: string,
  detail?: string,
  timestamp: string = new Date().toISOString(),
  id: string = `${timestamp}-${Math.random().toString(36).slice(2)}`,
): ActivityEntry {
  return { id, timestamp, user, action, ...(detail ? { detail } : {}) };
}

export function appendActivityEntry(
  entries: readonly ActivityEntry[],
  entry: ActivityEntry,
): ActivityEntry[] {
  return [entry, ...entries].slice(0, ACTIVITY_LIMIT);
}

export function readActivityLog(): ActivityEntry[] {
  try {
    const raw = localStorage.getItem(ACTIVITY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isActivityEntry) : [];
  } catch {
    return [];
  }
}

function writeActivityLog(entries: readonly ActivityEntry[]): void {
  localStorage.setItem(ACTIVITY_STORAGE_KEY, JSON.stringify(entries));
  window.dispatchEvent(new Event(ACTIVITY_UPDATE_EVENT));
}

export function logActivity(
  action: ActivityAction,
  detail?: string,
  user: string = useAuthStore.getState().session?.email ?? "Anonymous",
): ActivityEntry {
  const entry = createActivityEntry(action, user, detail);
  writeActivityLog(appendActivityEntry(readActivityLog(), entry));
  return entry;
}

export function clearActivityLog(): void {
  writeActivityLog([]);
}

export function subscribeActivity(listener: () => void): () => void {
  window.addEventListener(ACTIVITY_UPDATE_EVENT, listener);
  return () => window.removeEventListener(ACTIVITY_UPDATE_EVENT, listener);
}
