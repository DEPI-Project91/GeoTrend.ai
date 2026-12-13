import { supabase } from "@/lib/supabase";
import { useMemo, useState } from "react";
import { logActivity } from "@/features/activity/log";
import { detectLanguage } from "./nlu";
import {
  assistantLabel,
  createAssistantProvider,
  type AssistantContext,
  type AssistantIntent,
  type AssistantMessage,
  type AssistantReply,
  type AssistantSlot,
} from "./provider";
import type { PredictionInput } from "@/features/prediction/schema";

export interface ChatMessage extends AssistantMessage {
  sources?: AssistantReply["sources"];
  chips?: string[];
}

const WELCOME_TEXT = "أهلاً! اسأل عن الأسعار أو الاستثمار بالعربية أو الإنجليزية.\nHi! Ask about prices or investment in Arabic or English.";

function intentFromReply(reply: AssistantReply): AssistantIntent | null {
  const source = reply.sources.find((item) => item.tool === "assistant-intent");
  const intent = source?.inputs.intent;
  return typeof intent === "string" ? (intent as AssistantIntent) : null;
}

function slotFromReply(reply: AssistantReply): AssistantSlot | null {
  const source = reply.sources.find((item) => item.tool === "slot-filling");
  const slot = source?.inputs.slot;
  return typeof slot === "string" ? (slot as AssistantSlot) : null;
}

function inputFromReply(reply: AssistantReply): PredictionInput | null {
  const source = reply.sources.find(
    (item) => item.tool === "predictPrice" || item.tool === "dealCheck" || item.tool === "whatIf",
  );
  return source && source.inputs.input ? (source.inputs.input as PredictionInput) : null;
}

export function useAssistantChat() {
  const provider = useMemo(() => createAssistantProvider(), []);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "assistant", text: WELCOME_TEXT },
  ]);
  const [context, setContext] = useState<AssistantContext>({});
  const [lastReply, setLastReply] = useState<AssistantReply | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    const nextMessages: AssistantMessage[] = [
      ...messages.map(({ role, text: messageText }) => ({ role, text: messageText })),
      { role: "user", text: trimmed },
    ];
    setMessages((current) => [...current, { role: "user", text: trimmed }]);
    setLoading(true);
    setError(null);
    try {
      const reply = await provider.reply(nextMessages, context);
      let answerText = reply.text;
      // لو البوت بيسأل عن معلومة ناقصة، سيب سؤاله زي ما هو
      if (detectLanguage(trimmed) === "ar" && !slotFromReply(reply)) {
        const { data, error: aiError } = await supabase.functions.invoke("chat", {
          body: { question: trimmed, data: { draft: reply.text, sources: reply.sources } },
        });
        if (aiError) console.warn("Gemini error:", aiError);
        else if (data?.answer) answerText = data.answer;
      }
      setMessages((current) => [
        ...current,
        { role: "assistant", text: answerText, sources: reply.sources, chips: reply.chips },
      ]);
      const intent = intentFromReply(reply);
      if (intent) logActivity("assistant", intent);
      const nextInput = inputFromReply(reply);
      setContext((current) => ({
        ...current,
        language: detectLanguage(trimmed),
        pendingSlot: slotFromReply(reply),
        lastInput: nextInput ?? current.lastInput,
      }));
      setLastReply(reply);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Assistant unavailable.");
    } finally {
      setLoading(false);
    }
  }

  function clear() {
    setMessages([{ role: "assistant", text: WELCOME_TEXT }]);
    setContext({});
    setLastReply(null);
    setLoading(false);
    setError(null);
  }

  return {
    messages,
    loading,
    error,
    send,
    clear,
    label: assistantLabel(provider, lastReply),
    lastSources: lastReply?.sources ?? [],
    lastChips: lastReply?.chips ?? [],
  };
}
