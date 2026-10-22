// Единственное место, где фронт получает данные.
// Если NEXT_PUBLIC_API_URL пустой — отдаём моки из /ui/mocks.

import { mockClients, mockDetail, mockFeed, type ClientInfo } from "../mocks/registry";
import {
  AGENT_TRACE_PENDING,
  buildDemoAnswer,
  chatStepsFromInsightTrace,
  matchedInsightTrace,
  traceMatchesEvent,
} from "../demo/demo-reply";
import type { InsightCard, InsightDetail, InsightTrace, TraceStep } from "@/types/insight";
import { applyMockMode, type MockMode } from "./mock-mode";
import type { AgentAnswer } from "./types";

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "");

/** Клиент по умолчанию, пока выбор не задан в адресе или localStorage. */
export const DEFAULT_CLIENT_ID = "SYN_1";

async function fetchJson(path: string): Promise<Response> {
  return fetch(`${API_URL}${path}`, { headers: { Accept: "application/json" } });
}

/** GET /api/insights?client_id= — лента, по убыванию релевантности. */
export async function getInsights(
  clientId: string,
  mockMode: MockMode | null = null,
): Promise<InsightCard[]> {
  let items: unknown;
  if (!API_URL) {
    const mocked = applyMockMode<InsightCard[]>(mockMode, []);
    if (mocked) return mocked;
    items = mockFeed(clientId);
  } else {
    const res = await fetchJson(
      `/api/insights?client_id=${encodeURIComponent(clientId)}`,
    );
    if (!res.ok) throw new Error(`GET /api/insights: ${res.status}`);
    items = await res.json();
  }
  if (!Array.isArray(items)) throw new Error("Лента: ожидался массив");
  return [...(items as InsightCard[])].sort(
    (a, b) => b.relevance_score - a.relevance_score,
  );
}

/**
 * GET /api/insights/{client_id}/{news_id} — карточка.
 * null — если разбора для этой новости нет (404 или нет в моках).
 */
export async function getInsight(
  clientId: string,
  newsId: string | undefined,
  mockMode: MockMode | null = null,
): Promise<InsightDetail | null> {
  let detail: InsightDetail | null;
  if (!API_URL) {
    const mocked = applyMockMode<InsightDetail | null>(mockMode, null);
    if (mocked) return mocked;
    if (!newsId) return null;
    detail = mockDetail(clientId, newsId);
  } else {
    if (!newsId) return null;
    const res = await fetchJson(
      `/api/insights/${encodeURIComponent(clientId)}/${encodeURIComponent(newsId)}`,
    );
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`GET /api/insights/…: ${res.status}`);
    detail = (await res.json()) as InsightDetail;
  }
  if (detail && !detail.insight) throw new Error("Карточка: нет поля insight");
  return detail;
}

/**
 * Клиенты для переключателя. Эндпоинта списка клиентов в контракте нет:
 * на моках берём имена из client_context, при живом API показываем id.
 */
export function getClients(): ClientInfo[] {
  if (!API_URL) return mockClients();
  return mockClients().map((c) => ({ client_id: c.client_id, company_name: c.client_id }));
}

export interface TraceTotals {
  totalDurationMs: number;
  totalCostRub: number;
}

export interface AgentReply {
  trace: TraceStep[];
  /** Итог прогона, если бэк или мок его прислал. */
  traceTotals: TraceTotals | null;
  answer: AgentAnswer;
  /** true — ответ взят из демо-мока, потому что агент недоступен. */
  demo: boolean;
}

/** Ответ бэка: берём только answer (строка или { text }) и, если есть, trace. */
function parseChatReply(body: unknown): AgentReply | null {
  if (!body || typeof body !== "object") return null;
  const { answer, trace } = body as { answer?: unknown; trace?: unknown };
  const text =
    typeof answer === "string"
      ? answer
      : answer && typeof answer === "object" && typeof (answer as { text?: unknown }).text === "string"
        ? (answer as { text: string }).text
        : null;
  if (!text) return null;
  const raw = body as { total_duration_ms?: unknown; total_cost_rub?: unknown };
  const traceTotals =
    typeof raw.total_duration_ms === "number" && typeof raw.total_cost_rub === "number"
      ? { totalDurationMs: raw.total_duration_ms, totalCostRub: raw.total_cost_rub }
      : null;
  return {
    trace: Array.isArray(trace) ? (trace as TraceStep[]) : [],
    traceTotals,
    answer: { text },
    demo: false,
  };
}

/**
 * POST {API_URL}/api/chat { insight_id, question } -> { answer }.
 * Если адрес не задан или запрос не удался — демо-ответ из текущего инсайта
 * с demo: true (интерфейс покажет «Агент сейчас недоступен»).
 */
export async function askAgent(
  question: string,
  insightId: string | undefined,
  mockMode: MockMode | null = null,
  insight: InsightDetail | null = null,
): Promise<AgentReply> {
  const mocked = applyMockMode<{ trace: TraceStep[]; answer: AgentAnswer }>(
    mockMode,
    { trace: [], answer: { text: "" } },
  );
  if (mocked) return mocked.then((reply) => ({ ...reply, traceTotals: null, demo: false }));

  if (API_URL && question.trim()) {
    try {
      const res = await fetch(`${API_URL}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ insight_id: insightId, question }),
      });
      if (res.ok) {
        const reply = parseChatReply(await res.json());
        if (reply) return reply;
      }
    } catch {
      // сеть недоступна — ниже отдадим демо-ответ
    }
  }
  const eventId = insight?.insight.event?.event_id;
  const recorded = matchedInsightTrace(eventId);
  return {
    trace: recorded ? chatStepsFromInsightTrace() : [],
    traceTotals: recorded
      ? {
          totalDurationMs: recorded.total_duration_ms,
          totalCostRub: recorded.total_cost_rub,
        }
      : null,
    answer: { text: buildDemoAnswer(insight, question) },
    demo: true,
  };
}

export { AGENT_TRACE_PENDING };

/**
 * След прогона (mok_trace_001.json) — только для новости, чей event_id
 * записан в трейсе. Эндпоинта нет: при живом API не показываем ничего.
 */
export function getInsightTrace(eventId: string | undefined): InsightTrace | null {
  if (API_URL) return null;
  return matchedInsightTrace(eventId);
}

/** Заглушка вместо следа: только на моках и только если трейс про другую новость. */
export function isInsightTracePending(eventId: string | undefined): boolean {
  if (API_URL) return false;
  return !traceMatchesEvent(eventId);
}
