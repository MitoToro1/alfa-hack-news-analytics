// Единственное место, где фронт получает данные.
// Если NEXT_PUBLIC_API_URL пустой — отдаём моки из /ui/mocks.

import feedMock from "../../mocks/api-feed.json";
import insightMock from "../../mocks/api-insight.json";
import insight002Mock from "../mocks/mok_kartochki_002.json";
import traceMock from "../../mocks/trace.json";
import insightTraceMock from "../mocks/mok_trace_001.json";
import answerMock from "../../mocks/answer.json";
import type { InsightCard, InsightDetail, InsightTrace, TraceStep } from "@/types/insight";
import { applyMockMode, type MockMode } from "./mock-mode";
import type { AgentAnswer } from "./types";

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "");

/** Клиент по умолчанию, пока на фронте нет выбора клиента. */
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
    items = feedMock;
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
    const mocks = [insightMock, insight002Mock] as InsightDetail[];
    detail = mocks.find((item) => item.insight?.insight_id === newsId) ?? null;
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
 * Вопрос агенту: trace шагов + ответ.
 * Пока только моки: эндпоинта чата в контракте нет. Когда он появится,
 * заменить тело функции (в идеале — стрим шагов по SSE).
 */
export async function askAgent(
  question: string,
  mockMode: MockMode | null = null,
): Promise<{ trace: TraceStep[]; answer: AgentAnswer }> {
  void question;
  if (!API_URL) {
    const mocked = applyMockMode<{ trace: TraceStep[]; answer: AgentAnswer }>(
      mockMode,
      { trace: [], answer: { text: "" } },
    );
    if (mocked) return mocked;
  }
  return { trace: traceMock as TraceStep[], answer: answerMock as AgentAnswer };
}

/**
 * След одного прогона агента (mok_trace_001.json).
 * Эндпоинта в контракте нет: на моках отдаём файл, при живом API — ничего.
 */
export function getInsightTrace(): InsightTrace | null {
  if (API_URL) return null;
  return insightTraceMock as InsightTrace;
}
