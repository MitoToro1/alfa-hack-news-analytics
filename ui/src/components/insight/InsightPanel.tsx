import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/states/ErrorState";
import type { AsyncState } from "@/lib/use-async-data";
import type { InsightCard, InsightDetail } from "@/types/insight";
import { InsightDetailView } from "./InsightDetailView";

interface InsightPanelProps {
  /** Выбранная новость из ленты (для заголовка, пока грузится разбор). */
  selected: InsightCard | undefined;
  state: AsyncState<InsightDetail | null>;
  onRetry: () => void;
}

function Message({ children }: { children: string }) {
  return <p className="px-6 py-8 text-sm text-muted-foreground">{children}</p>;
}

function InsightSkeleton() {
  return (
    <div className="flex flex-col gap-4 px-6 pb-6" aria-busy="true" aria-label="Загрузка разбора">
      <Skeleton className="h-6 w-2/3" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-20 w-full" />
    </div>
  );
}

export function InsightPanel({ selected, state, onRetry }: InsightPanelProps) {
  let body;
  if (state.status === "loading") {
    body = <InsightSkeleton />;
  } else if (state.status === "error") {
    body = (
      <ErrorState
        className="px-6 py-8"
        message="Не удалось загрузить разбор."
        onRetry={onRetry}
      />
    );
  } else if (!selected) {
    body = <Message>Пока нет новостей для клиента</Message>;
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
