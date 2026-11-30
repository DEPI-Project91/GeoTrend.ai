import { useEffect, useRef, useState, type FormEvent } from "react";
import { SendHorizontal, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/components/ui/utils";
import { useAssistantChat } from "@/features/assistant/useAssistantChat";

const STARTER_CHIPS = [
  "كم سعر شقة 150 متر في التجمع؟",
  "I have 5M EGP, where can I buy the most sqm?",
  "Compare Cairo and Giza",
  "Is 6M a fair price for a 150 sqm apartment in New Cairo?",
  "ما العائد الإيجاري؟",
];

export function AssistantPage() {
  const chat = useAssistantChat();
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    if (typeof node.scrollTo === "function") {
      node.scrollTo({ top: node.scrollHeight });
      return;
    }
    node.scrollTop = node.scrollHeight;
  }, [chat.messages, chat.loading]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.trim()) return;
    void chat.send(draft);
    setDraft("");
  }

  return (
    <div className="mx-auto w-full px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.14em] text-primary">WORKSPACE</p>
          <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-tight lg:text-[40px]">Assistant</h1>
          <p className="mt-3 text-sm text-muted-foreground">{chat.label}</p>
        </div>
        <Button variant="outline" onClick={chat.clear}>
          <Trash2 className="me-2 size-4" aria-hidden /> Clear chat
        </Button>
      </header>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="flex min-w-0 flex-col rounded-xl border bg-white">
          <div
            ref={scrollRef}
            role="log"
            aria-live="polite"
            aria-busy={chat.loading}
            className="max-h-[62vh] min-h-[380px] space-y-4 overflow-y-auto p-4 sm:p-6"
          >
            {chat.messages.map((message, index) => (
              <div
                key={`${index}-${message.role}`}
                dir="auto"
                className={cn(
                  "max-w-[92%] whitespace-pre-wrap rounded-xl px-4 py-3 text-sm leading-relaxed",
                  message.role === "user"
                    ? "ms-auto bg-primary text-primary-foreground"
                    : "bg-secondary text-foreground",
                )}
              >
                {message.text}
              </div>
            ))}
            {chat.loading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                <span className="size-2 animate-pulse rounded-full bg-primary" />
                Thinking…
              </div>
            ) : null}
            {chat.error ? <p className="text-sm text-red-600">{chat.error}</p> : null}
          </div>

          <div className="flex flex-wrap gap-2 border-t p-4">
            {STARTER_CHIPS.map((chip) => (
              <Button
                key={chip}
                type="button"
                size="sm"
                variant="outline"
                disabled={chat.loading}
                onClick={() => void chat.send(chip)}
              >
                {chip}
              </Button>
            ))}
          </div>
          {chat.lastChips.length > 0 ? (
            <div className="flex flex-wrap gap-2 border-t p-4">
              {chat.lastChips.map((chip) => (
                <Button
                  key={chip}
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={chat.loading}
                  onClick={() => void chat.send(chip)}
                >
                  {chip}
                </Button>
              ))}
            </div>
          ) : null}

          <form onSubmit={onSubmit} className="flex items-center gap-2 border-t p-4">
            <Input
              dir="auto"
              aria-label="Message"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="اسأل عن الأسعار أو الاستثمار / Ask about prices or investment"
              disabled={chat.loading}
              className="h-11 flex-1 rounded-lg border border-slate-300 bg-white"
            />
            <Button type="submit" size="icon" disabled={chat.loading || !draft.trim()} aria-label="Send message">
              <SendHorizontal className="size-4" aria-hidden />
            </Button>
          </form>
        </section>

        <aside className="rounded-xl border bg-white p-6" aria-label="Sources">
          <h2 className="text-lg font-semibold">Sources</h2>
          <p className="mt-1 text-xs text-muted-foreground">Tool calls behind the last answer.</p>
          {chat.lastSources.length === 0 ? (
            <p className="mt-6 text-sm text-muted-foreground">No tool calls yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {chat.lastSources.map((source, index) => (
                <details key={`${source.tool}-${index}`} className="rounded-lg border p-3">
                  <summary className="cursor-pointer text-sm font-medium">{source.tool}</summary>
                  <p className="mt-2 break-words text-xs text-muted-foreground">{source.note}</p>
                  <pre className="mt-2 overflow-x-auto rounded bg-secondary/60 p-2 text-[11px] leading-relaxed">
                    {JSON.stringify(source.inputs, null, 2)}
                  </pre>
                </details>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
