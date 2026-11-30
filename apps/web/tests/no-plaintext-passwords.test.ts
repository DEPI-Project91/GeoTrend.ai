import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const bannedPasswords = ["Admin", "User", "Investor", "Broker", "Analyst"].map((prefix) => `${prefix}@123`);

function walk(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

describe("plaintext demo password cleanup", () => {
  it("finds no removed demo passwords in src, tests or README", () => {
    const root = resolve(process.cwd());
    const files = [...walk(join(root, "src")), ...walk(join(root, "tests")), join(root, "README.md")];

    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const password of bannedPasswords) {
        expect(text.includes(password), `${file} contains a removed demo password`).toBe(false);
      }
    }
  });
});
