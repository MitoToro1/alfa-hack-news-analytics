// Метка «Риск / Возможность» — только impact.type, не знак суммы и не число пунктов.

import type { InsightCard } from "@/types/insight";

export type InsightKind = "risk" | "opportunity";
export type FeedFilter = "all" | InsightKind;

/** Одна метка по типу влияния. neutral и пустой impact — без бейджа. */
export function getKinds(card: Pick<InsightCard, "impact">): InsightKind[] {
  const type = card.impact?.type;
  if (type === "risk" || type === "opportunity") return [type];
  return [];
}

export function matchesFilter(card: InsightCard, filter: FeedFilter): boolean {
  return filter === "all" || getKinds(card).includes(filter);
}
