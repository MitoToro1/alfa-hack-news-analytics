// Моки от команды, собранные по клиентам. Используются только пока
// NEXT_PUBLIC_API_URL пуст; файлы JSON не меняем.

import syn1Rate from "./syn1_rate.json";
import syn1Gold from "./syn1_gold.json";
import syn2Rate from "./syn2_rate.json";
import syn2Sanctions from "./syn2_sanctions.json";
import syn3Rate from "./syn3_rate.json";
import syn3Tax from "./syn3_tax.json";
import type { InsightCard, InsightDetail } from "@/types/insight";

export interface ClientInfo {
  client_id: string;
  company_name: string;
}

const DETAILS = [
  syn1Rate,
  syn1Gold,
  syn2Rate,
  syn2Sanctions,
  syn3Rate,
  syn3Tax,
] as unknown as InsightDetail[];

const clientOf = (d: InsightDetail) => d.insight.client_context.client_id;

/** Клиенты, для которых есть моки; имя берём из client_context. */
export function mockClients(): ClientInfo[] {
  const seen = new Map<string, ClientInfo>();
  for (const d of DETAILS) {
    const { client_id, company_name } = d.insight.client_context;
    if (!seen.has(client_id)) seen.set(client_id, { client_id, company_name });
  }
  return [...seen.values()].sort((a, b) => a.client_id.localeCompare(b.client_id));
}

export function mockDetail(clientId: string, key: string): InsightDetail | null {
  return (
    DETAILS.find((d) => clientOf(d) === clientId && d.insight.insight_id === key) ?? null
  );
}

/** Лента клиента. impact и matched_features подтягиваем из его разборов. */
export function mockFeed(clientId: string): InsightCard[] {
  const own = DETAILS.filter((d) => clientOf(d) === clientId);
  const cards: InsightCard[] = own.map((d) => ({
        insight_id: d.insight.insight_id,
        title: d.insight.event.title,
        source_type: d.insight.event.source_type,
        published_at: d.insight.event.published_at,
        relevance_score: d.insight.relevance.score,
        has_bank_perspective: Boolean(d.insight.bank_perspective),
        risks_count: d.insight.interpretation.risks.length,
        opportunities_count: d.insight.interpretation.opportunities.length,
        preview: d.insight.relevance.reasoning,
      }));
  return cards.map((card) => {
    const detail = own.find((d) => d.insight.insight_id === card.insight_id);
    return {
      ...card,
      impact: detail?.insight.impact,
      matched_features: detail?.insight.relevance.matched_features,
    };
  });
}
