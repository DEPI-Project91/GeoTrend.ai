import { beforeEach, describe, expect, it } from "vitest";
import { can, PERMISSIONS, ROLE_PERMISSIONS } from "@/features/auth/permissions";
import { useAuthStore } from "@/store/auth";
import type { Role } from "@/types/user";

const expected: Record<Role, readonly string[]> = {
  investor: ["predict", "insights", "assistant", "analytics", "save_estimates"],
  broker: ["predict", "insights", "assistant", "analytics", "save_estimates", "batch_estimate", "export"],
  analyst: ["predict", "insights", "assistant", "analytics", "model_diagnostics", "export"],
  admin: PERMISSIONS,
};

describe("role permission map", () => {
  beforeEach(() => {
    useAuthStore.setState({ session: null });
  });

  it.each(["investor", "broker", "analyst", "admin"] as const)("matches the %s permission list", (role) => {
    expect([...ROLE_PERMISSIONS[role]]).toEqual([...expected[role]]);
  });

  it("grants admin every listed permission", () => {
    expect([...ROLE_PERMISSIONS.admin].sort()).toEqual([...PERMISSIONS].sort());
  });

  it("checks permissions without relying on role names at the call site", () => {
    expect(can("predict", "investor")).toBe(true);
    expect(can("save_estimates", "investor")).toBe(true);
    expect(can("batch_estimate", "investor")).toBe(false);
    expect(can("export", "broker")).toBe(true);
    expect(can("model_diagnostics", "broker")).toBe(false);
    expect(can("model_diagnostics", "analyst")).toBe(true);
    expect(can("save_estimates", "analyst")).toBe(false);
    expect(can("manage_users", "admin")).toBe(true);
    expect(can("view_activity", "admin")).toBe(true);
    expect(can("toggle_features", "admin")).toBe(true);
    expect(can("predict", null)).toBe(false);
  });
});
