import { ScrollArea } from "@/components/ui/scroll-area";
import type { AsyncState } from "@/lib/use-async-data";
import type { InsightCard, InsightDetail } from "@/types/insight";
import { InsightDetailView } from "./InsightDetailView";

interface InsightPanelProps {
  /** Выбранная новость из ленты (для заголовка, пока грузится разбор). */
  selected: InsightCard | undefined;
  state: AsyncState<InsightDetail | null>;
}

function Message({ children }: { children: string }) {
  return <p className="px-6 py-8 text-sm text-muted-foreground">{children}</p>;
}

export function InsightPanel({ selected, state }: InsightPanelProps) {
  let body;
  if (!selected) {
    body = <Message>Выберите новость, чтобы увидеть разбор.</Message>;
  } else if (state.status === "loading") {
    body = <Message>Загружаем разбор…</Message>;
  } else if (state.status === "error") {
    body = <Message>Не удалось загрузить разбор. Попробуйте позже.</Message>;
  } else if (!state.data) {
    body = <Message>Для этой новости разбор пока не готов.</Message>;
  } else {
    body = <InsightDetailView detail={state.data} />;
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col" aria-label="Карточка инсайта">
      {selected ? (
        <div className="px-6 pb-3 pt-5">
          <h2 className="text-lg font-semibold leading-snug">{selected.title}</h2>
          <p className="text-xs text-muted-foreground">
            Релевантность для клиента: {Math.round(selected.relevance_score * 100)}%
          </p>
        </div>
      ) : null}
      <ScrollArea className="min-h-0 min-w-0 flex-1">{body}</ScrollArea>
    </section>
  );
}
