// Моки от команды, собранные по клиентам. Используются только пока
// NEXT_PUBLIC_API_URL пуст; файлы JSON не меняем.

import feedMock from "../../mocks/api-feed.json";
import insight001 from "./mok_kartochki_001_real.json";
import insight002 from "./mok_kartochki_002.json";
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
  insight001,
  insight002,
  syn2Rate,
  syn2Sanctions,
  syn3Rate,
  syn3Tax,
] as unknown as InsightDetail[];

const clientOf = (d: InsightDetail) => d.insight.client_context.client_id;

/**
 * Ключ новости в адресе. В файлах SYN_3 два разбора с одним insight_id ("ins_1"),
 * поэтому при совпадении внутри клиента добавляем event_id. Сами данные не меняем.
 */
function routeKey(detail: InsightDetail): string {
  const { insight_id, event } = detail.insight;
  const same = DETAILS.filter(
    (d) => clientOf(d) === clientOf(detail) && d.insight.insight_id === insight_id,
  );
  return same.length > 1 ? `${insight_id}__${event.event_id}` : insight_id;
}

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
  return DETAILS.find((d) => clientOf(d) === clientId && routeKey(d) === key) ?? null;
}

/** Лента клиента. impact и matched_features подтягиваем из его разборов. */
export function mockFeed(clientId: string): InsightCard[] {
  const own = DETAILS.filter((d) => clientOf(d) === clientId);
  const fromFeedFile =
    clientId === "SYN_1" ? (feedMock as unknown as InsightCard[]) : null;
  const cards: InsightCard[] = fromFeedFile
    ? fromFeedFile.map((c) => ({ ...c }))
    : own.map((d) => ({
        insight_id: routeKey(d),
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
    const detail = own.find((d) => routeKey(d) === card.insight_id);
    return {
      ...card,
      impact: detail?.insight.impact,
      matched_features: detail?.insight.relevance.matched_features,
    };
  });
}
