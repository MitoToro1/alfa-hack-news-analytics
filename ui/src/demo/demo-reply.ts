// Демо-ответ и след агента, когда живой чат недоступен.
// Текст собирается только из полей уже загруженного инсайта.
// mok_trace_001 относится к одной новости: её id лежит в summary шага («news:news_001»).

import insightTraceMock from "../mocks/mok_trace_001.json";
import type { AgentState, InsightDetail, InsightTrace, Source, TraceStep } from "@/types/insight";

export const AGENT_TRACE_PENDING =
  "След агента для этой новости будет после живого прогона";

const NO_INSIGHT = "По выбранной новости нет разбора.";

function insightTrace(): InsightTrace {
  return insightTraceMock as InsightTrace;
}

/** id новости из трейса: «news:news_001» → «news_001». */
export function traceNewsIds(trace: InsightTrace): string[] {
  const ids = new Set<string>();
  for (const step of trace.steps ?? []) {
    for (const match of step.summary?.matchAll(/news:([A-Za-z0-9_]+)/g) ?? []) {
      if (match[1]) ids.add(match[1]);
    }
  }
  return [...ids];
}

/** Трейс показываем только если event_id новости совпал с id внутри трейса. */
export function traceMatchesEvent(eventId: string | undefined): boolean {
  if (!eventId) return false;
  return traceNewsIds(insightTrace()).includes(eventId);
}

export function matchedInsightTrace(eventId: string | undefined): InsightTrace | null {
  return traceMatchesEvent(eventId) ? insightTrace() : null;
}

/** Шаги mok_trace для анимации в чате. Подписи берём из файла, не придумываем. */
export function chatStepsFromInsightTrace(): TraceStep[] {
  return [...(insightTrace().steps ?? [])]
    .sort((a, b) => a.index - b.index)
    .map((step) => ({
      state: step.state as AgentState,
      label_ru: step.label_ru,
      started_at: step.started_at,
      duration_ms: step.duration_ms,
      summary: step.summary,
      result_status: step.result_status,
      tools_called: step.tools_called ?? [],
      llm_usage: step.llm_usage ?? {},
    }));
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
}

/** [n] — номер источника в списке sources этого инсайта, как в остальном чате. */
function citationMarks(ids: string[] | undefined, sources: Source[]): string {
  const marks = (ids ?? [])
    .map((id) => sources.findIndex((source) => source.id === id))
    .filter((index) => index >= 0)
    .map((index) => `[${index + 1}]`);
  return marks.join("");
}

/** Текст утверждения и его ссылки. Точка после [n], чтобы следующая фраза не слиплась. */
function claimSentence(text: string, ids: string[] | undefined, sources: Source[]): string {
  const body = text.trim().replace(/[.!?…]+$/u, "");
  const marks = citationMarks(ids, sources);
  return marks ? `${body}. ${marks}.` : `${body}.`;
}

function isSourceQuestion(question: string): boolean {
  return /источник/i.test(question);
}

function sourceList(sources: Source[]): string {
  if (sources.length === 0) return "У этого инсайта нет источников.";
  return sources
    .map((source, index) => {
      const date = formatDate(source.published_at);
      const head = [`${index + 1}. ${source.title}`];
      if (date) head.push(date);
      let line = head.join(" — ");
      if (source.url) line += `\n${source.url} [${index + 1}]`;
      return line;
    })
    .join("\n");
}

/** Демо-текст: сводка и первые риски/возможности, либо список источников. */
export function buildDemoAnswer(detail: InsightDetail | null, question: string): string {
  const insight = detail?.insight;
  if (!insight) return NO_INSIGHT;
  const sources = insight.sources ?? [];
  if (isSourceQuestion(question)) return sourceList(sources);

  const parts: string[] = [];
  const summary = insight.ai_summary?.text?.trim();
  if (summary) parts.push(summary);
  const interpretation = insight.interpretation;
  for (const item of (interpretation?.risks ?? []).slice(0, 2)) {
    const text = item?.text?.trim();
    if (text) parts.push(claimSentence(text, item.citations, sources));
  }
  for (const item of (interpretation?.opportunities ?? []).slice(0, 2)) {
    const text = item?.text?.trim();
    if (text) parts.push(claimSentence(text, item.citations, sources));
  }
  return parts.join(" ") || NO_INSIGHT;
}
