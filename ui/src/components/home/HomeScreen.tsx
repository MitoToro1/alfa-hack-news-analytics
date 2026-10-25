"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { DEMO_USER_NAME } from "@/demo/demo-home";
import type { AsyncState } from "@/lib/use-async-data";
import type { InsightCard } from "@/types/insight";
import { AccountsBlock } from "./AccountsBlock";
import { WeeklyInsightsBlock } from "./WeeklyInsightsBlock";

interface HomeScreenProps {
  state: AsyncState<InsightCard[]>;
  companyName?: string;
  onOpenFeed: () => void;
  onOpenInsight: (insightId: string) => void;
  onOpenCheck: () => void;
  onRetry: () => void;
}

function formatToday(): string {
  const text = new Date()
    .toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    .replace(/\s*г\.$/, "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const noSubscribe = () => () => {};

/** Главный экран: приветствие, счета и постоянный блок «Инсайты недели». */
export function HomeScreen({
  state,
  companyName,
  onOpenFeed,
  onOpenInsight,
  onOpenCheck,
  onRetry,
}: HomeScreenProps) {
  // Дату берём на клиенте: на сервере часовой пояс другой, иначе будет расхождение.
  const today = useSyncExternalStore(noSubscribe, formatToday, () => "");
  const subtitle = [today, companyName].filter(Boolean).join(" · ");

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-3xl leading-tight font-bold">Добрый день, {DEMO_USER_NAME}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
        <Button size="lg" onClick={onOpenCheck} className="mt-4 rounded-xl px-4">
          Проверить свою новость
        </Button>
      </div>
      {/* В DOM счета идут после кнопки «Открыть ленту», чтобы Tab не уходил в body.
          На широком экране счета визуально остаются выше инсайтов. */}
      <div className="order-1 min-[641px]:order-2">
        <WeeklyInsightsBlock
          state={state}
          companyName={companyName}
          onOpenFeed={onOpenFeed}
          onOpenInsight={onOpenInsight}
          onRetry={onRetry}
        />
      </div>
      <div className="order-2 min-[641px]:order-1">
        <AccountsBlock />
      </div>
    </div>
  );
}
