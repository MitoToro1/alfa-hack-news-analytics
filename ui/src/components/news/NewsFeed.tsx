"use client";

import { useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/states/ErrorState";
import { matchesFilter, type FeedFilter } from "@/lib/insight-kind";
import type { AsyncState } from "@/lib/use-async-data";
import type { InsightCard } from "@/types/insight";
import { FeedFilters } from "./FeedFilters";
import { NewsCard } from "./NewsCard";

interface NewsFeedProps {
  state: AsyncState<InsightCard[]>;
  /** Название компании из client_context; пока неизвестно — общий заголовок. */
  companyName?: string;
  /** Выбранный клиент: по нему сохраняется оценка карточек. */
  clientId?: string;
  onSelect: (insightId: string) => void;
  onRetry: () => void;
}

const GRID = "grid grid-cols-1 gap-3 @2xl:grid-cols-2";

function FeedSkeleton() {
  return (
    <ul className={GRID} aria-busy="true" aria-label="Загрузка ленты">
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="rounded-card bg-card p-5">
          <Skeleton className="h-6 w-20 rounded-full" />
          <Skeleton className="mt-4 h-5 w-full" />
          <Skeleton className="mt-2 h-5 w-4/5" />
          <Skeleton className="mt-4 h-3 w-2/3" />
          <Skeleton className="mt-6 h-9 w-40 rounded-full" />
        </li>
      ))}
    </ul>
  );
}

function Message({ children }: { children: string }) {
  return <p className="rounded-card bg-card p-6 text-sm text-muted-foreground">{children}</p>;
}

export function NewsFeed({ state, companyName, clientId, onSelect, onRetry }: NewsFeedProps) {
  const [filter, setFilter] = useState<FeedFilter>("all");

  let body;
  let count: number | null = null;
  if (state.status === "loading") {
    body = <FeedSkeleton />;
  } else if (state.status === "error") {
    body = (
      <div className="rounded-card bg-card p-6">
        <ErrorState
          title="Не удалось загрузить ленту"
          message="Сервер не ответил или ответил с ошибкой."
          hint="Проверьте подключение и нажмите «Повторить»."
          onRetry={onRetry}
        />
      </div>
    );
  } else if (state.data.length === 0) {
    body = <Message>Пока нет новостей для клиента</Message>;
  } else {
    count = state.data.length;
    const visible = state.data.filter((item) => matchesFilter(item, filter));
    body =
      visible.length === 0 ? (
        <Message>В этой категории пока ничего нет</Message>
      ) : (
        <ul className={GRID}>
          {visible.map((item) => (
            <li key={item.insight_id}>
              <NewsCard item={item} clientId={clientId} onSelect={onSelect} />
            </li>
          ))}
        </ul>
      );
  }

  return (
    <section className="flex flex-col gap-4" aria-label="Лента новостей">
      <div>
        <h1 className="text-3xl leading-tight font-bold">
          {companyName ? `Лента · ${companyName}` : "Лента новостей"}
        </h1>
        {count !== null ? (
          <p className="mt-1 text-sm text-muted-foreground">Важных для вас новостей: {count}</p>
        ) : null}
      </div>
      <FeedFilters value={filter} onChange={setFilter} />
      {body}
    </section>
  );
}
