import { create } from "zustand";
import type { Role } from "@/types/user";
import { fetchAccount } from "@/features/auth/accountStore";
import type { AuthIdentity } from "@/features/auth/authService";
import { supabase } from "@/lib/supabase";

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
  refreshFromServer: () => Promise<void>;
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

    return parsed;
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

// The cached session only drives the UI; Supabase row level security guards the data.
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
    void supabase.auth.signOut({ scope: "local" });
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
  refreshFromServer: async () => {
    if (!useAuthStore.getState().session) return;
    try {
      const { data } = await supabase.auth.getSession();
      const account = data.session ? await fetchAccount(data.session.user.id) : null;
      if (account) useAuthStore.getState().signIn(account);
      else useAuthStore.getState().signOut();
    } catch {
      return;
    }
  },
}));

void useAuthStore.getState().refreshFromServer();
