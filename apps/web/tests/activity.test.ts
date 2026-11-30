import { beforeEach, describe, expect, it } from "vitest";
import {
  ACTIVITY_LIMIT,
  appendActivityEntry,
  clearActivityLog,
  createActivityEntry,
  logActivity,
  readActivityLog,
  type ActivityEntry,
} from "@/features/activity/log";

describe("activity log", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("keeps only the 200 newest entries", () => {
    let entries: ActivityEntry[] = [];
    for (let index = 0; index < ACTIVITY_LIMIT + 5; index += 1) {
      entries = appendActivityEntry(
        entries,
        createActivityEntry("estimate", "investor@example.test", `Estimate ${index}`, "2026-01-01T00:00:00.000Z", `id-${index}`),
      );
    }

    expect(entries).toHaveLength(200);
    expect(entries[0].detail).toBe("Estimate 204");
    expect(entries[entries.length - 1].detail).toBe("Estimate 5");
  });

  it("caps persisted activity at 200 entries", () => {
    for (let index = 0; index < ACTIVITY_LIMIT + 10; index += 1) {
      logActivity("login", `Login ${index}`, "broker@example.test");
    }

    const stored = readActivityLog();
    expect(stored).toHaveLength(200);
    expect(stored[0].detail).toBe("Login 209");
    expect(stored[0].user).toBe("broker@example.test");
  });

  it("clears the stored log", () => {
    logActivity("export", "Estimate CSV", "analyst@example.test");
    expect(readActivityLog()).toHaveLength(1);

    clearActivityLog();
    expect(readActivityLog()).toHaveLength(0);
  });
});
