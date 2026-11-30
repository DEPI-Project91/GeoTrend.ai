import type { Role } from "@/types/user";

export const ACCOUNT_STORAGE_KEY = "geotrend.accounts.v1";
export const PASSWORD_ITERATIONS = 210000;
export const SALT_BYTES = 16;
const ACCOUNT_UPDATE_EVENT = "geotrend:accounts-updated";
export const LOCAL_ROLES = ["investor", "broker", "analyst"] as const;

export type LocalAccountRole = (typeof LOCAL_ROLES)[number];

export interface StoredAccount {
  id: string;
  name: string;
  email: string;
  role: LocalAccountRole;
  salt: string;
  hash: string;
  iterations: number;
  createdAt: string;
}

export interface CreateAccountInput {
  name: string;
  email: string;
  password: string;
}

const encoder = new TextEncoder();
const hex = /^[0-9a-f]+$/i;

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function fromHex(value: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(value.length / 2));
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function constantTimeEqual(left: string, right: string): boolean {
  const length = Math.max(left.length, right.length);
  let difference = left.length ^ right.length;
  for (let index = 0; index < length; index += 1) {
    difference |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return difference === 0;
}

export async function derivePasswordHash(
  password: string,
  salt: string,
  iterations: number = PASSWORD_ITERATIONS,
): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: fromHex(salt), iterations, hash: "SHA-256" },
    key,
    256,
  );
  return toHex(new Uint8Array(bits));
}

export async function verifyPasswordHash(
  password: string,
  salt: string,
  expected: string,
  iterations: number,
): Promise<boolean> {
  const actual = await derivePasswordHash(password, salt, iterations);
  return constantTimeEqual(actual, expected);
}

function isLocalAccountRole(value: unknown): value is LocalAccountRole {
  return LOCAL_ROLES.includes(value as LocalAccountRole);
}

function isStoredAccount(value: unknown): value is StoredAccount {
  if (!value || typeof value !== "object") return false;
  const account = value as Record<string, unknown>;
  return (
    typeof account.id === "string" &&
    typeof account.name === "string" &&
    typeof account.email === "string" &&
    isLocalAccountRole(account.role) &&
    typeof account.salt === "string" && hex.test(account.salt) && account.salt.length % 2 === 0 &&
    typeof account.hash === "string" && hex.test(account.hash) && account.hash.length === 64 &&
    typeof account.iterations === "number" && Number.isFinite(account.iterations) && account.iterations > 0 &&
    typeof account.createdAt === "string"
  );
}

function createId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now()}-${toHex(crypto.getRandomValues(new Uint8Array(8)))}`;
}

export function readAccounts(): StoredAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNT_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isStoredAccount) : [];
  } catch {
    return [];
  }
}

function writeAccounts(accounts: readonly StoredAccount[]): void {
  localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(accounts));
  window.dispatchEvent(new Event(ACCOUNT_UPDATE_EVENT));
}

export function subscribeAccounts(listener: () => void): () => void {
  window.addEventListener(ACCOUNT_UPDATE_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(ACCOUNT_UPDATE_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

export function findAccountByEmail(email: string): StoredAccount | null {
  const normalized = normalizeEmail(email);
  return readAccounts().find((account) => account.email === normalized) ?? null;
}

export function findAccountById(id: string): StoredAccount | null {
  return readAccounts().find((account) => account.id === id) ?? null;
}

export function emailExists(email: string): boolean {
  return findAccountByEmail(email) !== null;
}

export async function createAccount({ name, email, password }: CreateAccountInput): Promise<StoredAccount> {
  const normalized = normalizeEmail(email);
  if (!name.trim() || !normalized || !password) throw new Error("Name, email and password are required.");
  if (emailExists(normalized)) throw new Error("An account with this email already exists in this browser.");

  const salt = toHex(crypto.getRandomValues(new Uint8Array(SALT_BYTES)));
  const hash = await derivePasswordHash(password, salt);
  const account: StoredAccount = {
    id: createId(),
    name: name.trim(),
    email: normalized,
    role: "investor",
    salt,
    hash,
    iterations: PASSWORD_ITERATIONS,
    createdAt: new Date().toISOString(),
  };
  writeAccounts([...readAccounts(), account]);
  return account;
}

export async function verifyAccountPassword(account: StoredAccount, password: string): Promise<boolean> {
  return verifyPasswordHash(password, account.salt, account.hash, account.iterations);
}

export function updateAccountName(id: string, name: string): StoredAccount | null {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Name is required.");
  const accounts = readAccounts();
  const index = accounts.findIndex((account) => account.id === id);
  if (index < 0) return null;
  const updated = { ...accounts[index], name: trimmed };
  const next = [...accounts];
  next[index] = updated;
  writeAccounts(next);
  return updated;
}

export async function changeAccountPassword(
  id: string,
  currentPassword: string,
  newPassword: string,
): Promise<StoredAccount | null> {
  const account = findAccountById(id);
  if (!account) return null;
  if (!(await verifyAccountPassword(account, currentPassword))) {
    throw new Error("Current password is incorrect.");
  }
  const salt = toHex(crypto.getRandomValues(new Uint8Array(SALT_BYTES)));
  const hash = await derivePasswordHash(newPassword, salt);
  const accounts = readAccounts();
  const index = accounts.findIndex((item) => item.id === id);
  if (index < 0) return null;
  const updated = { ...accounts[index], salt, hash, iterations: PASSWORD_ITERATIONS };
  const next = [...accounts];
  next[index] = updated;
  writeAccounts(next);
  return updated;
}

export function setAccountRole(id: string, role: LocalAccountRole): StoredAccount | null {
  const accounts = readAccounts();
  const index = accounts.findIndex((account) => account.id === id);
  if (index < 0) return null;
  const updated = { ...accounts[index], role };
  const next = [...accounts];
  next[index] = updated;
  writeAccounts(next);
  return updated;
}

export function deleteAccount(id: string): boolean {
  const accounts = readAccounts();
  const next = accounts.filter((account) => account.id !== id);
  if (next.length === accounts.length) return false;
  writeAccounts(next);
  return true;
}

export function roleFromAccount(account: StoredAccount): Role {
  return account.role;
}
