export const LOGIN_THROTTLE_KEY = "geotrend.login-throttle.v1";
export const MAX_FAILURES = 5;
export const FAILURE_WINDOW_MS = 5 * 60 * 1000;
export const BLOCK_DURATION_MS = 60 * 1000;

interface ThrottleState {
  failures: number[];
  blockedUntil: number;
}

const emptyState = (): ThrottleState => ({ failures: [], blockedUntil: 0 });

function readState(): ThrottleState {
  try {
    const raw = localStorage.getItem(LOGIN_THROTTLE_KEY);
    if (!raw) return emptyState();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return emptyState();
    const value = parsed as Partial<ThrottleState>;
    return {
      failures: Array.isArray(value.failures) ? value.failures.filter((entry) => typeof entry === "number") : [],
      blockedUntil: typeof value.blockedUntil === "number" ? value.blockedUntil : 0,
    };
  } catch {
    return emptyState();
  }
}

function writeState(state: ThrottleState): void {
  localStorage.setItem(LOGIN_THROTTLE_KEY, JSON.stringify(state));
}

export function loginBlockRemaining(now: number = Date.now()): number {
  const state = readState();
  const remaining = state.blockedUntil - now;
  if (remaining <= 0) {
    if (state.blockedUntil) writeState(emptyState());
    return 0;
  }
  return remaining;
}

export function canAttemptLogin(): boolean {
  return loginBlockRemaining() === 0;
}

export function recordFailedLogin(now: number = Date.now()): number {
  const state = readState();
  if (state.blockedUntil > now) return state.blockedUntil - now;
  const failures = [...state.failures, now].filter((timestamp) => now - timestamp <= FAILURE_WINDOW_MS);
  if (failures.length >= MAX_FAILURES) {
    const blockedUntil = now + BLOCK_DURATION_MS;
    writeState({ failures: [], blockedUntil });
    return BLOCK_DURATION_MS;
  }
  writeState({ failures, blockedUntil: 0 });
  return 0;
}

export function clearLoginFailures(): void {
  writeState(emptyState());
}
