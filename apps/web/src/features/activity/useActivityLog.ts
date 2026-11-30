import { useEffect, useState } from "react";
import { readActivityLog, subscribeActivity, type ActivityEntry } from "@/features/activity/log";

export function useActivityLog(): ActivityEntry[] {
  const [entries, setEntries] = useState<ActivityEntry[]>(readActivityLog);
  useEffect(() => subscribeActivity(() => setEntries(readActivityLog())), []);
  return entries;
}
