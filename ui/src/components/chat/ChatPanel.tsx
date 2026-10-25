"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  /** false — агент ещё отвечает, текст вопроса нужно оставить в поле. */
  onAsk: (question: string) => boolean;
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
  const listRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  // На узком экране чат закрывает страницу: после перехода к источнику его закрываем,
  // чтобы подсветка была видна.
  useEffect(() => {
    const onCited = () => {
      if (window.innerWidth < 1280) onClose();
    };
    window.addEventListener("insight-source-cited", onCited);
    return () => window.removeEventListener("insight-source-cited", onCited);
  }, [onClose]);

  // Новые шаги докручиваем вниз, только если пользователь и так был внизу.
  // Иначе предыдущий вопрос остаётся там, куда он прокрутил.
  useEffect(() => {
    const el = listRef.current;
    if (!el || !stickToBottom.current) return;
    el.scrollTop = el.scrollHeight;
  }, [turns]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    // Пока агент отвечает, вопрос остаётся в поле — его не стираем.
    if (onAsk(draft)) setDraft("");
  }

  return (
    <aside
      id={id}
      aria-label="Чат с агентом"
      className="fixed inset-0 z-30 flex w-full min-w-0 flex-col bg-background md:absolute md:inset-y-0 md:right-0 md:left-auto md:z-20 md:w-[380px] md:border-l md:shadow-lg xl:static xl:z-auto xl:shrink-0 xl:shadow-none"
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b px-4">
        <h2 className="text-sm font-semibold">Спросить агента</h2>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label="Свернуть чат">
          Свернуть
        </Button>
      </div>

      <div
        ref={listRef}
        onScroll={() => {
          const el = listRef.current;
          if (!el) return;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="min-h-0 min-w-0 flex-1 overflow-y-auto"
      >
        <div className="flex min-w-0 flex-col gap-5 px-4 py-4">
          {turns.length === 0 && idle === "loading" ? (
            <ChatSkeleton />
          ) : turns.length === 0 && idle === "error" ? (
            <ErrorState message="Агент сейчас недоступен. Попробуйте позже." onRetry={onRetry} />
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
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex shrink-0 gap-2 border-t px-4 py-3" aria-busy={busy}>
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={busy}
          placeholder={busy ? "Агент отвечает…" : "Спросите агента…"}
          aria-label={busy ? "Агент отвечает…" : "Вопрос агенту"}
          className="min-w-0 flex-1"
        />
        <Button type="submit" disabled={busy || !draft.trim()} className="shrink-0">
          {busy ? "Агент отвечает…" : "Отправить"}
        </Button>
      </form>
    </aside>
  );
}
