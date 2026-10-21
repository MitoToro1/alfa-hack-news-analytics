import { ScrollArea } from "@/components/ui/scroll-area";
import type { AsyncState } from "@/lib/use-async-data";
import type { InsightCard } from "@/types/insight";
import { NewsListItem } from "./NewsListItem";

interface NewsFeedProps {
  state: AsyncState<InsightCard[]>;
  selectedId?: string;
  onSelect: (insightId: string) => void;
}

function Message({ children }: { children: string }) {
  return <p className="px-6 py-8 text-sm text-muted-foreground">{children}</p>;
}

export function NewsFeed({ state, selectedId, onSelect }: NewsFeedProps) {
  let body;
  if (state.status === "loading") {
    body = <Message>Загружаем ленту…</Message>;
  } else if (state.status === "error") {
    body = <Message>Не удалось загрузить ленту. Попробуйте позже.</Message>;
  } else if (state.data.length === 0) {
    body = <Message>Нет новостей для выбранного клиента.</Message>;
  } else {
    body = (
      <ul className="flex flex-col gap-3 px-6 pb-6">
        {state.data.map((item) => (
          <li key={item.insight_id}>
            <NewsListItem
              item={item}
              selected={item.insight_id === selectedId}
              onSelect={onSelect}
            />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section className="flex min-h-0 flex-col" aria-label="Лента новостей">
      <div className="px-6 pb-3 pt-5">
        <h2 className="text-lg font-semibold">Лента новостей</h2>
        <p className="text-xs text-muted-foreground">
          Сначала самое важное для клиента
        </p>
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">{body}</ScrollArea>
    </section>
  );
}
