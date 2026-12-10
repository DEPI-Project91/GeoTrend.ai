import { supabase } from "@/lib/supabase";
import type { Role } from "@/types/user";

export const LOCAL_ROLES = ["investor", "broker", "analyst"] as const;
export type LocalAccountRole = (typeof LOCAL_ROLES)[number];

export interface Account {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
  lastLogin: string | null;
}

interface ProfileRow {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
  created_at: string;
  last_login: string | null;
}

const ROLES: readonly string[] = [...LOCAL_ROLES, "admin"];

function toAccount(row: ProfileRow): Account {
  return {
    id: row.id,
    name: row.name ?? "",
    email: row.email ?? "",
    role: (ROLES.includes(row.role) ? row.role : "investor") as Role,
    createdAt: row.created_at,
    lastLogin: row.last_login,
  };
}

function check(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

export async function fetchAccount(id: string): Promise<Account | null> {
  const { data, error } = await supabase.from("profiles").select("*").eq("id", id).maybeSingle();
  check(error);
  return data ? toAccount(data as ProfileRow) : null;
}

export async function fetchAccounts(): Promise<Account[]> {
  const { data, error } = await supabase.from("profiles").select("*").order("created_at", { ascending: false });
  check(error);
  return ((data ?? []) as ProfileRow[]).map(toAccount);
}

async function openAccount(id: string): Promise<Account> {
  await supabase.rpc("touch_login");
  const account = await fetchAccount(id);
  if (!account) throw new Error("Account profile was not found.");
  return account;
}

export async function createAccount(input: { name: string; email: string; password: string }): Promise<Account> {
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    options: { data: { name: input.name.trim() } },
  });
  check(error);
  if (!data.session || !data.user) throw new Error("Account created. Confirm your email, then sign in.");
  return openAccount(data.user.id);
}

export async function signInAccount(email: string, password: string): Promise<Account | null> {
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error || !data.user) return null;
  return openAccount(data.user.id);
}

export async function updateAccountName(id: string, name: string): Promise<Account> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Name is required.");
  check((await supabase.rpc("update_my_name", { new_name: trimmed })).error);
  const account = await fetchAccount(id);
  if (!account) throw new Error("Account could not be updated.");
  return account;
}

export async function changeAccountPassword(email: string, currentPassword: string, newPassword: string): Promise<void> {
  const verify = await supabase.auth.signInWithPassword({ email, password: currentPassword });
  if (verify.error) throw new Error("Current password is incorrect.");
  check((await supabase.auth.updateUser({ password: newPassword })).error);
}

export async function setAccountRole(id: string, role: LocalAccountRole): Promise<void> {
  check((await supabase.from("profiles").update({ role }).eq("id", id)).error);
}

export async function deleteAccount(id: string): Promise<void> {
  check((await supabase.rpc("delete_user", { target: id })).error);
}

export async function deleteOwnAccount(): Promise<void> {
  check((await supabase.rpc("delete_me")).error);
}
