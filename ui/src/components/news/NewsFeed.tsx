import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/states/ErrorState";
import type { AsyncState } from "@/lib/use-async-data";
import type { InsightCard } from "@/types/insight";
import { NewsListItem } from "./NewsListItem";

interface NewsFeedProps {
  state: AsyncState<InsightCard[]>;
  selectedId?: string;
  onSelect: (insightId: string) => void;
  onRetry: () => void;
}

function FeedSkeleton() {
  return (
    <ul className="flex flex-col gap-3 px-6 pb-6" aria-busy="true" aria-label="Загрузка ленты">
      {[0, 1, 2].map((i) => (
        <li key={i} className="rounded-lg border bg-card p-4">
          <div className="mb-3 flex justify-between">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-3 w-16" />
          </div>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="mt-2 h-4 w-4/5" />
          <Skeleton className="mt-3 h-3 w-2/3" />
        </li>
      ))}
    </ul>
  );
}

export function NewsFeed({ state, selectedId, onSelect, onRetry }: NewsFeedProps) {
  let body;
  if (state.status === "loading") {
    body = <FeedSkeleton />;
  } else if (state.status === "error") {
    body = (
      <ErrorState
        className="px-6 py-8"
        message="Не удалось загрузить ленту."
        onRetry={onRetry}
      />
    );
  } else if (state.data.length === 0) {
    body = (
      <p className="px-6 py-8 text-sm text-muted-foreground">
        Пока нет новостей для клиента
      </p>
    );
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
