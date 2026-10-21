import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { AgentStep, ChatMessage } from "@/lib/types";
import type { Source } from "@/types/insight";
import { AgentSteps } from "./AgentSteps";
import { ChatMessageBubble } from "./ChatMessageBubble";

interface ChatPanelProps {
  id: string;
  messages: ChatMessage[];
  steps: AgentStep[];
  sources: Source[];
  onClose: () => void;
}

/**
 * Правая панель чата шириной 380px. На ширине от 1280px сдвигает карточку,
 * на планшете накладывается поверх неё.
 */
export function ChatPanel({ id, messages, steps, sources, onClose }: ChatPanelProps) {
  return (
    <aside
      id={id}
      aria-label="Чат с агентом"
      className="absolute inset-y-0 right-0 z-20 flex w-[380px] max-w-full flex-col border-l bg-background shadow-lg xl:static xl:z-auto xl:shrink-0 xl:shadow-none"
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b px-4">
        <h2 className="text-sm font-semibold">Спросить агента</h2>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label="Свернуть чат">
          Свернуть
        </Button>
      </div>

      {steps.length > 0 ? (
        <div className="shrink-0 border-b bg-secondary/40 px-4 py-3">
          <h3 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
            Шаги агента
          </h3>
          <AgentSteps steps={steps} />
        </div>
      ) : null}

      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="flex flex-col gap-3 px-4 py-4">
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

      <form className="flex shrink-0 gap-2 border-t px-4 py-3">
        <Input
          placeholder="Спросите агента…"
          aria-label="Вопрос агенту"
        />
        <Button type="button">Отправить</Button>
      </form>
    </aside>
  );
}
