import type { Role } from "@/types/user";
import { signInAccount } from "./accountStore";

export function landingRouteForRole(role: Role): string {
  return role === "admin" ? "/admin" : "/overview";
}

export interface AuthIdentity {
  id: string;
  role: Role;
  name: string;
  email: string;
}

export async function authenticate(email: string, password: string): Promise<AuthIdentity | null> {
  return signInAccount(email, password);
}
