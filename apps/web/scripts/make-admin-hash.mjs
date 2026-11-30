import { pbkdf2Sync, randomBytes } from "node:crypto";
import { stdin as input, stdout as output } from "node:process";
import { createInterface } from "node:readline/promises";

const ITERATIONS = 210000;
const SALT_BYTES = 16;
const KEY_BYTES = 32;
const MIN_PASSWORD_LENGTH = 14;

const showPassword = process.argv.length === 3 && process.argv[2] === "--show";
if (process.argv.length > 2 && !showPassword) {
  console.error("This script does not accept arguments. Run it without a password.");
  process.exit(1);
}

let pendingInput = "";
let activeConsumer = null;

input.on("data", (chunk) => {
  const text = chunk.toString("utf8");
  if (activeConsumer) {
    const remainder = activeConsumer(text);
    if (remainder) pendingInput += remainder;
  } else {
    pendingInput += text;
  }
});
input.pause();

function promptLine(query, hidden) {
  return new Promise((resolve, reject) => {
    let value = "";
    let settled = false;
    const useRaw = typeof input.setRawMode === "function";
    const wasRaw = useRaw ? input.isRaw : false;

    const cleanup = () => {
      activeConsumer = null;
      if (useRaw) input.setRawMode(wasRaw);
      input.pause();
    };

    const finish = (error) => {
      if (settled) return "";
      settled = true;
      output.write("\n");
      cleanup();
      if (error) reject(error);
      else resolve(value);
      return "";
    };

    const consume = (text) => {
      if (settled) return text;
      let index = 0;
      while (index < text.length) {
        const character = text[index];
        if (character === "\r" || character === "\n") {
          index += 1;
          const other = character === "\r" ? "\n" : "\r";
          if (text[index] === other) index += 1;
          finish();
          return text.slice(index);
        }
        if (character === "\u0003") {
          finish(new Error("Cancelled."));
          return text.slice(index + 1);
        }
        if (character === "\u007f" || character === "\b") {
          value = value.slice(0, -1);
          if (useRaw) output.write("\b \b");
          index += 1;
          continue;
        }
        value += character;
        if (useRaw) output.write(hidden ? "*" : character);
        index += 1;
      }
      return "";
    };

    activeConsumer = consume;
    output.write(query);
    if (useRaw) input.setRawMode(true);
    input.resume();
    if (pendingInput) {
      const buffered = pendingInput;
      pendingInput = "";
      const remainder = consume(buffered);
      if (remainder) pendingInput += remainder;
    }
  });
}

function createVisibleReader() {
  const rl = createInterface({ input, output, terminal: false });
  const lines = rl[Symbol.asyncIterator]();
  activeConsumer = () => "";
  input.resume();

  return {
    async question(query) {
      output.write(query);
      const { value, done } = await lines.next();
      return done ? "" : value;
    },
    close() {
      rl.close();
      activeConsumer = null;
      input.pause();
    },
  };
}

async function main() {
  try {
    if (showPassword) output.write("(visible mode)\n");

    const reader = showPassword ? createVisibleReader() : null;
    let email;
    let password;
    let confirmation;
    try {
      email = reader
        ? (await reader.question("Admin email: ")).trim().toLowerCase()
        : (await promptLine("Admin email: ", false)).trim().toLowerCase();
      if (!email || !email.includes("@")) throw new Error("Enter a valid admin email.");

      password = reader
        ? await reader.question("Admin password (at least 14 characters, visible): ")
        : await promptLine("Admin password (at least 14 characters, hidden): ", true);
      confirmation = reader
        ? await reader.question("Confirm admin password: ")
        : await promptLine("Confirm admin password: ", true);
    } finally {
      if (reader) reader.close();
    }

    if (password !== confirmation) throw new Error("Passwords do not match");
    if (password.length < MIN_PASSWORD_LENGTH) {
      throw new Error(`The password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
    }

    const salt = randomBytes(SALT_BYTES).toString("hex");
    const hash = pbkdf2Sync(password, Buffer.from(salt, "hex"), ITERATIONS, KEY_BYTES, "sha256").toString("hex");
    output.write("\nPaste this into src/features/auth/adminAccount.ts:\n\n");
    output.write("export const adminAccount = {\n");
    output.write(`  email: ${JSON.stringify(email)},\n`);
    output.write(`  salt: ${JSON.stringify(salt)},\n`);
    output.write(`  hash: ${JSON.stringify(hash)},\n`);
    output.write(`  iterations: ${ITERATIONS},\n`);
    output.write("} as const;\n\n");
    output.write("The password was never printed or saved.\n");
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not generate the admin hash.");
    process.exitCode = 1;
  }
}

await main();
