import { beforeEach, describe, expect, it } from "vitest";
import {
  BLOCK_DURATION_MS,
  canAttemptLogin,
  clearLoginFailures,
  FAILURE_WINDOW_MS,
  loginBlockRemaining,
  recordFailedLogin,
} from "@/features/auth/loginThrottle";

beforeEach(() => {
  localStorage.clear();
  clearLoginFailures();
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
