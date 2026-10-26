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
import {
  ApiError,
  OFFLINE_ERROR,
  TIMEOUT_ERROR,
  UNKNOWN_ERROR,
  describeHttpError,
  serverDetail,
} from "./api-errors";
import type { AgentAnswer } from "./types";

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "");

/** Клиент по умолчанию, пока выбор не задан в адресе или localStorage. */
export const DEFAULT_CLIENT_ID = "SYN_1";

async function fetchJson(path: string): Promise<Response> {
  return fetch(`${API_URL}${path}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
}

function sortedFeed(items: InsightCard[]): InsightCard[] {
  return [...items].sort((a, b) => b.relevance_score - a.relevance_score);
}

/** Локальная лента, если бэкенд недоступен. */
function feedFromMocks(clientId: string): InsightCard[] {
  return sortedFeed(mockFeed(clientId));
}

/** GET /api/insights?client_id= — лента, по убыванию релевантности. */
export async function getInsights(
  clientId: string,
  mockMode: MockMode | null = null,
): Promise<InsightCard[]> {
  if (!API_URL) {
    const mocked = applyMockMode<InsightCard[]>(mockMode, []);
    if (mocked) return mocked;
    return feedFromMocks(clientId);
  }
  try {
    const res = await fetchJson(
      `/api/insights?client_id=${encodeURIComponent(clientId)}`,
    );
    if (!res.ok) return feedFromMocks(clientId);
    const items: unknown = await res.json();
    if (!Array.isArray(items)) return feedFromMocks(clientId);
    return sortedFeed(items as InsightCard[]);
  } catch {
    return feedFromMocks(clientId);
  }
}

/**
 * GET /api/insights/{client_id}/{news_id} — карточка.
 * Если бэкенд ответил ошибкой или сеть оборвалась — карточка из локальных моков.
 * null — только когда этой новости нет и в моках.
 */
export async function getInsight(
  clientId: string,
  newsId: string | undefined,
  mockMode: MockMode | null = null,
): Promise<InsightDetail | null> {
  if (!API_URL) {
    const mocked = applyMockMode<InsightDetail | null>(mockMode, null);
    if (mocked) return mocked;
    if (!newsId) return null;
    return mockDetail(clientId, newsId);
  }
  if (!newsId) return null;
  try {
    const res = await fetchJson(
      `/api/insights/${encodeURIComponent(clientId)}/${encodeURIComponent(newsId)}`,
    );
    if (!res.ok) return mockDetail(clientId, newsId);
    const detail = (await res.json()) as InsightDetail;
    if (!detail?.insight) return mockDetail(clientId, newsId);
    return detail;
  } catch {
    return mockDetail(clientId, newsId);
  }
}

/**
 * Клиенты для переключателя. Эндпоинта списка клиентов в контракте нет:
 * на моках берём имена из client_context, при живом API показываем id.
 */
export function getClients(): ClientInfo[] {
  if (!API_URL) return mockClients();
  return mockClients().map((c) => ({
    client_id: c.client_id,
    company_name: c.client_id,
    industry: c.industry,
  }));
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

const CHAT_TIMEOUT_MS = 60_000;

/**
 * POST {API_URL}/api/chat { insight_id, question } -> { answer }.
 * Ошибка, 500, сеть или таймаут — исключение, без демо-ответа.
 * Демо остаётся только если адрес API не задан.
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
    const res = await fetch(`${API_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ insight_id: insightId, question }),
      signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`POST /api/chat: ${res.status}`);
    const reply = parseChatReply(await res.json());
    if (!reply) throw new Error("POST /api/chat: пустой ответ");
    return reply;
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

export function isApiConfigured(): boolean {
  return API_URL.length > 0;
}

export interface ArbitraryNewsInput {
  client_id: string;
  title: string;
  body: string;
  url: string | null;
}

const ARBITRARY_TIMEOUT_MS = 180_000;

/** POST /api/insights/arbitrary. Без адреса API не вызывается. */
export async function createArbitraryInsight(
  input: ArbitraryNewsInput,
): Promise<{ detail: InsightDetail; trace: unknown }> {
  if (!API_URL) {
    throw new Error("API не задан");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ARBITRARY_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_URL}/api/insights/arbitrary`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(input),
      signal: controller.signal,
    });
    if (!res.ok) {
      let errBody: unknown = null;
      try {
        errBody = await res.json();
      } catch {
        errBody = null;
      }
      throw new ApiError(describeHttpError(res.status, serverDetail(errBody)), res.status);
    }
    const payload: unknown = await res.json();
    if (!payload || typeof payload !== "object") throw new ApiError({ ...UNKNOWN_ERROR, message: "Сервер вернул пустой ответ." });
    const p = payload as { schema_version?: string; insight?: unknown; trace?: unknown };
    const detail = (p.schema_version ? p : p.insight) as InsightDetail;
    if (!detail?.insight?.insight_id) throw new ApiError({ ...UNKNOWN_ERROR, message: "Сервер вернул ответ в неожиданном формате." });
    return { detail, trace: (p.trace ?? []) as unknown };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new ApiError(TIMEOUT_ERROR);
    }
    if (error instanceof TypeError || (error instanceof Error && /failed to fetch|networkerror|load failed/i.test(error.message))) {
      throw new ApiError(OFFLINE_ERROR);
    }
    throw new ApiError(UNKNOWN_ERROR);
  } finally {
    clearTimeout(timer);
  }
}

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
