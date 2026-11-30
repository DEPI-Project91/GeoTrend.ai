import { LocalProvider } from "./localProvider";
import type {
  AssistantMessage,
  AssistantProviderHandle,
  AssistantReply,
  AssistantSource,
  AssistantContext,
} from "./provider";

function isAssistantSource(value: unknown): value is AssistantSource {
  if (!value || typeof value !== "object") return false;
  const source = value as Record<string, unknown>;
  return (
    typeof source.tool === "string" &&
    Boolean(source.inputs) &&
    typeof source.inputs === "object" &&
    typeof source.note === "string"
  );
}

function isAssistantReply(value: unknown): value is AssistantReply {
  if (!value || typeof value !== "object") return false;
  const reply = value as Record<string, unknown>;
  return (
    typeof reply.text === "string" &&
    Array.isArray(reply.sources) &&
    reply.sources.every(isAssistantSource) &&
    (reply.chips === undefined ||
      (Array.isArray(reply.chips) && reply.chips.every((chip) => typeof chip === "string")))
  );
}

export class RemoteProvider implements AssistantProviderHandle {
  readonly kind = "remote" as const;

  constructor(
    private readonly url: string,
    private readonly fallback: LocalProvider = new LocalProvider(),
  ) {}

  async reply(messages: readonly AssistantMessage[], context: AssistantContext): Promise<AssistantReply> {
    try {
      const response = await fetch(this.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages }),
      });
      if (!response.ok) throw new Error(`Remote assistant returned ${response.status}.`);
      const payload: unknown = await response.json();
      if (!isAssistantReply(payload)) throw new Error("Remote assistant returned an invalid reply.");
      return payload;
    } catch {
      const localReply = await this.fallback.reply(messages, context);
      const fallbackSource: AssistantSource = {
        tool: "assistant-provider",
        inputs: { provider: "local-fallback" },
        note: "Remote assistant unavailable; rule-based fallback used.",
      };
      return { ...localReply, sources: [fallbackSource, ...localReply.sources] };
    }
  }
}
