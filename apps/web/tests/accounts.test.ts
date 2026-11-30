import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  changeAccountPassword,
  createAccount,
  deleteAccount,
  derivePasswordHash,
  emailExists,
  findAccountByEmail,
  PASSWORD_ITERATIONS,
  readAccounts,
  setAccountRole,
  verifyPasswordHash,
} from "@/features/auth/accountStore";
import { adminAccount, isAdminConfigured } from "@/features/auth/adminAccount";
import { authenticate, HIDDEN_ADMIN_ID } from "@/features/auth/authService";
import {
  BLOCK_DURATION_MS,
  canAttemptLogin,
  clearLoginFailures,
  FAILURE_WINDOW_MS,
  loginBlockRemaining,
  recordFailedLogin,
} from "@/features/auth/loginThrottle";
import { SESSION_STORAGE_KEY, useAuthStore } from "@/store/auth";

const SALT = "ab".repeat(16);

function throwawayPassword(prefix = "Test"): string {
  return `${prefix}${randomUUID().replace(/-/g, "")}9!`;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  clearLoginFailures();
  useAuthStore.setState({ session: null });
});

describe("password hashing", () => {
  it("round-trips a hash and rejects a wrong password", async () => {
    const password = throwawayPassword();
    const hash = await derivePasswordHash(password, SALT);

    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(await verifyPasswordHash(password, SALT, hash, PASSWORD_ITERATIONS)).toBe(true);
    expect(await verifyPasswordHash(`${password}x`, SALT, hash, PASSWORD_ITERATIONS)).toBe(false);
  });
});

describe("local accounts", () => {
  it("stores a lowercased email and rejects duplicates", async () => {
    const password = throwawayPassword();
    const account = await createAccount({ name: "First User", email: "  User@Example.test ", password });

    expect(account.email).toBe("user@example.test");
    expect(emailExists("USER@example.test")).toBe(true);
    expect(findAccountByEmail("user@example.test")?.id).toBe(account.id);
    await expect(createAccount({ name: "Second User", email: "user@example.test", password }))
      .rejects.toThrow("An account with this email already exists in this browser.");
  });

  it("always defaults to investor and ignores a client-supplied role", async () => {
    const password = throwawayPassword();
    const input = {
      name: "Role Test",
      email: "role@example.test",
      password,
      role: "admin",
    } as unknown as Parameters<typeof createAccount>[0];

    const account = await createAccount(input);
    expect(account.role).toBe("investor");
    expect(readAccounts()[0]?.role).toBe("investor");
  });

  it("changes a password only after verifying the old one", async () => {
    const password = throwawayPassword();
    const replacement = throwawayPassword("Fresh");
    const account = await createAccount({ name: "Password User", email: "password@example.test", password });

    await expect(changeAccountPassword(account.id, `${password}x`, replacement)).rejects.toThrow("Current password is incorrect.");
    const updated = await changeAccountPassword(account.id, password, replacement);
    expect(updated).not.toBeNull();
    expect(await verifyPasswordHash(replacement, updated!.salt, updated!.hash, updated!.iterations)).toBe(true);
  });

  it("deletes an account from this browser", async () => {
    const account = await createAccount({
      name: "Delete User",
      email: "delete@example.test",
      password: throwawayPassword(),
    });

    expect(deleteAccount(account.id)).toBe(true);
    expect(findAccountByEmail(account.email)).toBeNull();
  });
});

describe("hidden administrator", () => {
  it("is disabled while placeholders are empty", async () => {
    expect(isAdminConfigured(adminAccount)).toBe(false);
    expect(await authenticate("admin@example.test", throwawayPassword())).toBeNull();
  });

  it("authenticates with a test-generated hash", async () => {
    const password = throwawayPassword("Admin");
    const hash = await derivePasswordHash(password, SALT);
    const config = { email: "Admin@Example.test", salt: SALT, hash, iterations: PASSWORD_ITERATIONS };

    const identity = await authenticate(" admin@example.test ", password, config);
    expect(identity).toEqual({
      id: HIDDEN_ADMIN_ID,
      role: "admin",
      name: "Administrator",
      email: "admin@example.test",
    });
    expect(await authenticate("admin@example.test", `${password}x`, config)).toBeNull();
  });
});

describe("login throttling", () => {
  it("blocks after five failures and clears after the block expires", () => {
    const now = Date.now();
    for (let attempt = 0; attempt < 4; attempt += 1) {
      expect(recordFailedLogin(now)).toBe(0);
    }
    expect(recordFailedLogin(now)).toBe(BLOCK_DURATION_MS);
    expect(canAttemptLogin()).toBe(false);
    expect(loginBlockRemaining(now)).toBe(BLOCK_DURATION_MS);
    expect(loginBlockRemaining(now + BLOCK_DURATION_MS + 1)).toBe(0);
  });

  it("forgets attempts older than five minutes", () => {
    const now = Date.now();
    for (let attempt = 0; attempt < 4; attempt += 1) {
      expect(recordFailedLogin(now)).toBe(0);
    }
    expect(recordFailedLogin(now + FAILURE_WINDOW_MS + 1)).toBe(0);
  });
});

describe("session rederivation", () => {
  it("reads the role from the stored account instead of trusting the session", async () => {
    const account = await createAccount({
      name: "Stored User",
      email: "stored@example.test",
      password: throwawayPassword(),
    });
    setAccountRole(account.id, "broker");
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({
      id: account.id,
      role: "investor",
      name: "Stale Name",
      email: account.email,
    }));

    useAuthStore.getState().revalidateSession();
    expect(useAuthStore.getState().session).toEqual({
      id: account.id,
      role: "broker",
      name: "Stored User",
      email: account.email,
    });
  });

  it("clears an administrator session when the hidden account is not configured", () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({
      id: HIDDEN_ADMIN_ID,
      role: "admin",
      name: "Administrator",
      email: "admin@example.test",
    }));

    useAuthStore.getState().revalidateSession();
    expect(useAuthStore.getState().session).toBeNull();
  });
});
