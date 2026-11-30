import { createElement, Fragment, type ReactElement, type ReactNode } from "react";
import {
  isPermissionAvailable,
  useFeatureFlags,
} from "@/features/settings/featureFlags";
import { useAuthStore } from "@/store/auth";
import type { Role } from "@/types/user";

export const PERMISSIONS = [
  "predict",
  "insights",
  "assistant",
  "analytics",
  "save_estimates",
  "batch_estimate",
  "export",
  "model_diagnostics",
  "manage_users",
  "view_activity",
  "toggle_features",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const INVESTOR_PERMISSIONS: readonly Permission[] = [
  "predict",
  "insights",
  "assistant",
  "analytics",
  "save_estimates",
];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  investor: INVESTOR_PERMISSIONS,
  broker: [...INVESTOR_PERMISSIONS, "batch_estimate", "export"],
  analyst: ["predict", "insights", "assistant", "analytics", "model_diagnostics", "export"],
  admin: PERMISSIONS,
};

export function can(permission: Permission, role?: Role | null): boolean {
  const activeRole = role === undefined ? useAuthStore.getState().session?.role : role;
  if (!activeRole) return false;
  return ROLE_PERMISSIONS[activeRole]?.includes(permission) ?? false;
}

export function useCan(permission: Permission): boolean {
  const role = useAuthStore((state) => state.session?.role);
  const flags = useFeatureFlags();
  return can(permission, role) && isPermissionAvailable(permission, flags);
}

export interface CanProps {
  permission: Permission;
  children: ReactNode;
  fallback?: ReactNode;
}

export function Can({ permission, children, fallback = null }: CanProps): ReactElement | null {
  return useCan(permission) ? createElement(Fragment, null, children) : createElement(Fragment, null, fallback);
}

export function permissionsForRole(role: Role | undefined): readonly Permission[] {
  return role ? ROLE_PERMISSIONS[role] : [];
}
