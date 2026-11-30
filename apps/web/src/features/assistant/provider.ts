import type { PredictionInput } from "@/features/prediction/schema";
import type { ModelOptions, PredictionResult } from "@/features/prediction/types";
import { LocalProvider } from "./localProvider";
import { RemoteProvider } from "./remoteProvider";

export const LOCAL_ASSISTANT_LABEL = "Rule-based assistant (runs in your browser)";
export const REMOTE_ASSISTANT_LABEL = "LLM assistant";

export type AssistantLanguage = "ar" | "en";
export type AssistantIntent =
  | "estimate"
  | "what_if"
  | "deal_check"
  | "budget"
  | "compare"
  | "explain_model"
  | "data_source"
  | "help"
  | "out_of_scope";

export type AssistantSlot =
  | "type"
  | "region"
  | "city"
  | "subArea"
  | "compound"
  | "sizeSqm"
  | "bedrooms"
  | "bathrooms"
  | "paymentMethod"
  | "askingPrice"
  | "budget"
  | "regions";

export interface AssistantMessage {
  role: "user" | "assistant";
  text: string;
}

export interface AssistantSource {
  tool: string;
  inputs: Record<string, unknown>;
  note: string;
}

export interface AssistantReply {
  text: string;
  sources: AssistantSource[];
  chips?: string[];
}

export interface AssistantContext {
  language?: AssistantLanguage;
  pendingSlot?: AssistantSlot | null;
  lastInput?: PredictionInput | null;
  lastResult?: PredictionResult | null;
  options?: ModelOptions;
}

export interface AssistantProvider {
  reply(messages: readonly AssistantMessage[], context: AssistantContext): Promise<AssistantReply>;
}

export type AssistantProviderKind = "local" | "remote";

export interface AssistantProviderHandle extends AssistantProvider {
  kind: AssistantProviderKind;
}

export function createAssistantProvider(): AssistantProviderHandle {
  const url = import.meta.env.VITE_ASSISTANT_URL;
  return typeof url === "string" && url.trim()
    ? new RemoteProvider(url.trim())
    : new LocalProvider();
}

export function assistantLabel(provider: AssistantProviderHandle, reply?: AssistantReply | null): string {
  const fallback = reply?.sources.some(
    (source) => source.tool === "assistant-provider" && source.inputs.provider === "local-fallback",
  );
  return provider.kind === "remote" && !fallback ? REMOTE_ASSISTANT_LABEL : LOCAL_ASSISTANT_LABEL;
}
