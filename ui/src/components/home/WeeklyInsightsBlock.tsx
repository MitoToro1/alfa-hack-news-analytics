import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/states/ErrorState";
import type { AsyncState } from "@/lib/use-async-data";
import type { InsightCard } from "@/types/insight";
import { WeeklyInsightCard } from "./WeeklyInsightCard";

interface WeeklyInsightsBlockProps {
  state: AsyncState<InsightCard[]>;
  /** Название компании, если уже известно. */
  companyName?: string;
  onOpenFeed: () => void;
  onOpenInsight: (insightId: string) => void;
  onRetry: () => void;
}

const MAX_CARDS = 3;
const GRID = "grid grid-cols-1 gap-3 @2xl:grid-cols-3";

function eventsWord(n: number): string {
  const lastTwo = n % 100;
  const last = n % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return "событий";
  if (last === 1) return "событие";
  if (last >= 2 && last <= 4) return "события";
  return "событий";
}

/** Постоянный блок «Инсайты недели» на главной: топ-карточки из ленты. */
export function WeeklyInsightsBlock({
  state,
  companyName,
  onOpenFeed,
  onOpenInsight,
  onRetry,
}: WeeklyInsightsBlockProps) {
  const items = state.status === "ok" ? state.data.slice(0, MAX_CARDS) : [];

  let body;
  if (state.status === "loading") {
    body = (
      <div className={GRID} aria-busy="true" aria-label="Загрузка инсайтов">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-2xl bg-page p-4">
            <Skeleton className="h-6 w-20 rounded-full" />
            <Skeleton className="mt-3 h-5 w-full" />
            <Skeleton className="mt-2 h-4 w-4/5" />
          </div>
        ))}
      </div>
    );
  } else if (state.status === "error") {
    body = <ErrorState
        title="Не удалось загрузить инсайты"
        message="Сервер не ответил или ответил с ошибкой."
        hint="Нажмите «Повторить» или откройте ленту позже."
        onRetry={onRetry}
      />;
  } else if (items.length === 0) {
    body = <p className="text-sm text-muted-foreground">Пока нет новостей для клиента</p>;
  } else {
    body = (
      <ul className={GRID}>
        {items.map((item) => (
          <li key={item.insight_id} className="h-full">
            <WeeklyInsightCard item={item} onOpen={onOpenInsight} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section
      aria-label="Инсайты недели"
      className="rounded-card border-t-4 border-alfa-red bg-card p-5 @xl:p-6"
    >
      {/* Кнопка в вёрстке справа от заголовка, а в порядке Tab — после карточек,
          чтобы фокус с последней карточки не проваливался в body. */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="order-1 min-w-0 flex-1">
          <p className="text-xs font-bold tracking-wide text-alfa-red uppercase">
            Инсайты недели
          </p>
          <h2 className="mt-1 text-xl leading-snug font-bold">
            {items.length > 0
              ? companyName
                ? `${items.length} ${eventsWord(items.length)} · ${companyName}`
                : `${items.length} ${eventsWord(items.length)}`
              : "События, которые повлияют на вашу компанию"}
          </h2>
        </div>
        <div className="order-3 mt-4 w-full">{body}</div>
        <Button size="lg" onClick={onOpenFeed} className="order-2 rounded-xl px-4">
          Открыть ленту
        </Button>
      </div>
    </section>
  );
}
