import type { Role } from "@/types/user";
import {
  derivePasswordHash,
  findAccountByEmail,
  normalizeEmail,
  PASSWORD_ITERATIONS,
  verifyAccountPassword,
  verifyPasswordHash,
} from "./accountStore";
import { adminAccount, isAdminConfigured, type AdminAccountConfig } from "./adminAccount";

export const HIDDEN_ADMIN_ID = "hidden-admin";
const DUMMY_SALT = "00000000000000000000000000000000";

export function landingRouteForRole(role: Role): string {
  return role === "admin" ? "/admin" : "/overview";
}

export interface AuthIdentity {
  id: string;
  role: Role;
  name: string;
  email: string;
}

async function dummyDerivation(password: string): Promise<void> {
  await derivePasswordHash(password, DUMMY_SALT, PASSWORD_ITERATIONS);
}

export async function authenticate(
  email: string,
  password: string,
  adminConfig: AdminAccountConfig = adminAccount,
): Promise<AuthIdentity | null> {
  const normalized = normalizeEmail(email);

  if (isAdminConfigured(adminConfig) && normalized === normalizeEmail(adminConfig.email)) {
    const valid = await verifyPasswordHash(password, adminConfig.salt, adminConfig.hash, adminConfig.iterations);
    if (!valid) return null;
    return {
      id: HIDDEN_ADMIN_ID,
      role: "admin",
      name: "Administrator",
      email: normalized,
    };
  }

  const account = findAccountByEmail(normalized);
  if (!account) {
    await dummyDerivation(password);
    return null;
  }

  const valid = await verifyAccountPassword(account, password);
  if (!valid) return null;
  return { id: account.id, role: account.role, name: account.name, email: account.email };
}
