// В карточке ленты нет поля «риск / возможность», есть только счётчики
// risks_count и opportunities_count. Метку считаем из них в одном месте.

import type { InsightCard } from "@/types/insight";

export type InsightKind = "risk" | "opportunity";
export type FeedFilter = "all" | InsightKind;

function toCount(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Каких меток заслуживает карточка: чего больше, то и показываем.
 * При равенстве (и не нуле) честно показываем обе. Нет ни того ни другого — пусто.
 */
export function getKinds(
  card: Pick<InsightCard, "risks_count" | "opportunities_count">,
): InsightKind[] {
  const risks = toCount(card.risks_count);
  const opportunities = toCount(card.opportunities_count);
  if (risks === 0 && opportunities === 0) return [];
  if (risks > opportunities) return ["risk"];
  if (opportunities > risks) return ["opportunity"];
  return ["risk", "opportunity"];
}

export function matchesFilter(card: InsightCard, filter: FeedFilter): boolean {
  return filter === "all" || getKinds(card).includes(filter);
}
