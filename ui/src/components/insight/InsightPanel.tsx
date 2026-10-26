import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/states/ErrorState";
import type { AsyncState } from "@/lib/use-async-data";
import type { InsightCard, InsightDetail } from "@/types/insight";
import { InsightDetailView } from "./InsightDetailView";
import { InsightHeader } from "./InsightHeader";

interface InsightPanelProps {
  /** Выбранная новость из ленты (заголовок, пока грузится разбор). */
  selected: InsightCard | undefined;
  /** Название компании, если уже известно. */
  companyName?: string;
  state: AsyncState<InsightDetail | null>;
  onRetry: () => void;
  onBack: () => void;
}

function InsightSkeleton() {
  return (
    <div
      className="flex flex-col gap-3 rounded-card bg-card p-5"
      aria-busy="true"
      aria-label="Загрузка разбора"
    >
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-5 w-56" />
      <Skeleton className="h-20 w-full" />
    </div>
  );
}

function Message({ children }: { children: string }) {
  return <p className="rounded-card bg-card p-6 text-sm text-muted-foreground">{children}</p>;
}

/** Страница инсайта: «назад к ленте» и либо разбор, либо состояние загрузки/ошибки/пусто. */
export function InsightPanel({ selected, companyName, state, onRetry, onBack }: InsightPanelProps) {
  let body;
  if (state.status === "ok" && state.data) {
    body = (
      <InsightDetailView
        detail={state.data}
        feedbackId={selected?.insight_id ?? state.data.insight.insight_id}
      />
    );
  } else {
    let content;
    if (state.status === "loading") {
      content = <InsightSkeleton />;
    } else if (state.status === "error") {
      content = (
        <div className="rounded-card bg-card p-6">
          <ErrorState
            title="Не удалось загрузить разбор"
            message="Сервер не ответил или ответил с ошибкой."
            hint="Нажмите «Повторить» или вернитесь в ленту."
            onRetry={onRetry}
          />
        </div>
      );
    } else if (!selected) {
      // Панель открыта по ?news=, но такого id в ленте нет.
      content = (
        <div className="rounded-card bg-card p-6">
          <ErrorState
            title="Разбор не найден"
            message="Такой новости нет в ленте этого клиента: ссылка устарела или относится к другому клиенту."
            hint="Вернитесь в ленту и выберите новость из списка."
          />
        </div>
      );
    } else {
      content = <Message>Для этой новости разбор пока не готов.</Message>;
    }
    body = (
      <div className="flex max-w-3xl flex-col gap-3">
        {selected ? <InsightHeader title={selected.title} companyName={companyName} /> : null}
        {content}
      </div>
    );
  }

  return (
    <section className="flex flex-col gap-3" aria-label="Карточка инсайта">
      <button
        type="button"
        onClick={onBack}
        className="w-fit rounded-md px-1 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        ← К ленте
      </button>
      {body}
    </section>
  );
}
