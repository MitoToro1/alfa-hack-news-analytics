import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { AgentStep, ChatMessage } from "@/lib/types";
import type { Source } from "@/types/insight";
import { AgentSteps } from "./AgentSteps";
import { ChatMessageBubble } from "./ChatMessageBubble";

interface ChatPanelProps {
  messages: ChatMessage[];
  steps: AgentStep[];
  sources: Source[];
}

export function ChatPanel({ messages, steps, sources }: ChatPanelProps) {
  return (
    <section
      className="flex h-72 shrink-0 flex-col border-t bg-background"
      aria-label="Чат с агентом"
    >
      <div className="flex min-h-0 flex-1">
        <ScrollArea className="min-h-0 min-w-0 flex-1">
          <div className="flex flex-col gap-3 px-6 py-4">
            {messages.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Задайте вопрос по выбранной новости или клиенту.
              </p>
            ) : (
              messages.map((m) => (
                <ChatMessageBubble key={m.id} message={m} sources={sources} />
              ))
            )}
          </div>
        </ScrollArea>

        <aside className="hidden w-64 shrink-0 border-l px-4 py-4 md:block">
          <h3 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
            Шаги агента
          </h3>
          <AgentSteps steps={steps} />
        </aside>
      </div>

      <form className="flex gap-2 border-t px-6 py-3">
        <Input
          placeholder="Спросите агента о новости или клиенте…"
          aria-label="Вопрос агенту"
        />
        <Button type="button">Отправить</Button>
      </form>
    </section>
  );
}
