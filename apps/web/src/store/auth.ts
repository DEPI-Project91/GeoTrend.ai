import { create } from "zustand";
import type { Role } from "@/types/user";
import { findAccountByEmail, findAccountById, normalizeEmail } from "@/features/auth/accountStore";
import { adminAccount, isAdminConfigured } from "@/features/auth/adminAccount";
import { HIDDEN_ADMIN_ID, type AuthIdentity } from "@/features/auth/authService";

export const SESSION_STORAGE_KEY = "geotrend.session.v1";
const ROLES: readonly Role[] = ["investor", "broker", "analyst", "admin"];

export interface AuthSession {
  id: string;
  role: Role;
  name: string;
  email: string;
}

interface AuthState {
  session: AuthSession | null;
  signIn: (identity: AuthIdentity) => void;
  signOut: () => void;
  updateSessionName: (name: string) => void;
  revalidateSession: () => void;
}

function isSession(value: unknown): value is AuthSession {
  if (!value || typeof value !== "object") return false;
  const session = value as Record<string, unknown>;
  return (
    typeof session.id === "string" &&
    ROLES.includes(session.role as Role) &&
    typeof session.name === "string" &&
    typeof session.email === "string"
  );
}

function readStoredSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isSession(parsed)) return null;

    const account = findAccountById(parsed.id) ?? findAccountByEmail(parsed.email);
    if (account) {
      return { id: account.id, role: account.role, name: account.name, email: account.email };
    }

    if (
      parsed.role === "admin" &&
      isAdminConfigured() &&
      normalizeEmail(parsed.email) === normalizeEmail(adminAccount.email)
    ) {
      return {
        id: HIDDEN_ADMIN_ID,
        role: "admin",
        name: "Administrator",
        email: normalizeEmail(adminAccount.email),
      };
    }

    return null;
  } catch {
    return null;
  }
}

function writeStoredSession(session: AuthSession | null): void {
  try {
    if (session) sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    else sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    return;
  }
}

// This is a browser-only demo: session and account data are client-side and not real security.
export const useAuthStore = create<AuthState>((set) => ({
  session: readStoredSession(),
  signIn: (identity) => {
    const session: AuthSession = {
      id: identity.id,
      role: identity.role,
      name: identity.name,
      email: identity.email,
    };
    writeStoredSession(session);
    set({ session });
  },
  signOut: () => {
    writeStoredSession(null);
    set({ session: null });
  },
  updateSessionName: (name) => {
    const current = useAuthStore.getState().session;
    if (!current) return;
    const session = { ...current, name };
    writeStoredSession(session);
    set({ session });
  },
  revalidateSession: () => set({ session: readStoredSession() }),
}));
