"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/states/ErrorState";
import type { ChatIdle, ChatTurn } from "@/lib/use-agent-chat";
import type { Source } from "@/types/insight";
import { ChatTurnView } from "./ChatTurnView";

interface ChatPanelProps {
  id: string;
  turns: ChatTurn[];
  busy: boolean;
  sources: Source[];
  /** Состояние панели, пока в ней нет сообщений. */
  idle: ChatIdle;
  onAsk: (question: string) => void;
  onRetry: () => void;
  onClose: () => void;
}

function ChatSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Загрузка чата">
      <Skeleton className="ml-auto h-10 w-2/3" />
      <Skeleton className="h-4 w-36" />
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-4/5" />
    </div>
  );
}

/**
 * Правая панель чата шириной 380px. На ширине от 1280px сдвигает карточку,
 * на планшете накладывается поверх неё.
 */
export function ChatPanel({
  id,
  turns,
  busy,
  sources,
  idle,
  onAsk,
  onRetry,
  onClose,
}: ChatPanelProps) {
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  // Прокручиваем вниз, когда появляются новые шаги и текст.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [turns]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy || !draft.trim()) return;
    onAsk(draft);
    setDraft("");
  }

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

      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="flex flex-col gap-5 px-4 py-4">
          {turns.length === 0 && idle === "loading" ? (
            <ChatSkeleton />
          ) : turns.length === 0 && idle === "error" ? (
            <ErrorState message="Не удалось получить ответ агента." onRetry={onRetry} />
          ) : turns.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Задайте вопрос по выбранной новости или клиенту.
            </p>
          ) : (
            turns.map((turn, index) => (
              <ChatTurnView
                key={turn.id}
                turn={turn}
                sources={sources}
                onRetry={index === turns.length - 1 ? onRetry : undefined}
              />
            ))
          )}
          <div ref={endRef} />
        </div>
      </ScrollArea>

      <form onSubmit={handleSubmit} className="flex shrink-0 gap-2 border-t px-4 py-3">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Спросите агента…"
          aria-label="Вопрос агенту"
        />
        <Button type="submit" disabled={busy || !draft.trim()}>
          Отправить
        </Button>
      </form>
    </aside>
  );
}
