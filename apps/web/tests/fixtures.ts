import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { vi } from "vitest";

export const dataDirectory = resolve(process.cwd(), "public", "data");

export function readJsonFile(fileName: string): unknown {
  return JSON.parse(readFileSync(resolve(dataDirectory, fileName), "utf8")) as unknown;
}

export function assertGuard<T>(fileName: string, value: unknown, guard: (value: unknown) => value is T): T {
  if (!guard(value)) throw new Error(`${fileName} does not match its declared TypeScript type.`);
  return value;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isString(value: unknown): value is string {
  return typeof value === "string";
}

export function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

export function isArrayOf<T>(value: unknown, guard: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every((item) => guard(item));
}

export function stubDataFetch(): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const marker = "/data/";
      const start = url.indexOf(marker);
      if (start < 0) throw new Error(`Unexpected fetch URL: ${url}`);
      const fileName = url.slice(start + marker.length).split("?")[0];
      const payload = readJsonFile(fileName);
      return { ok: true, status: 200, json: async () => payload } as Response;
    }),
  );
}
