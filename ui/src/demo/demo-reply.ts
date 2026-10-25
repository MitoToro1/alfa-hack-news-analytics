// Демо-ответ и след агента, когда живой чат недоступен.
// Текст собирается только из полей уже загруженного инсайта.
// mok_trace_001 относится к одной новости: её id лежит в summary шага («news:news_001»).

import insightTraceMock from "../mocks/mok_trace_001.json";
import { displaySourceTitle } from "@/utils/display-text";
import { visibleSources } from "@/utils/source-index";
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

function relevanceWord(score: number): "высокая" | "средняя" | "низкая" {
  if (score >= 0.8) return "высокая";
  if (score >= 0.5) return "средняя";
  return "низкая";
}

const SERVICE_CODE =
  /\b(?:bank_perspective|bank_analytics|needs_data|no_analytics|data_required_hint|fts_flag|fts_country|impact\.[a-z_]+)\b/i;
const SERVICE_CODE_ALL = new RegExp(SERVICE_CODE.source, "gi");

/** Убирает из демо-текста id, коды и числовую релевантность. JSON не меняется. */
function cleanDemoText(text: string, score: number | undefined): string {
  let cleaned = text.replace(/\s*\((?:news|ana|ins|src|client)_[A-Za-z0-9_]+\)/g, "");
  cleaned = cleaned.replace(/\s*\([a-z0-9_.]+\s*=\s*[^)]+\)/gi, "");
  if (typeof score === "number" && Number.isFinite(score)) {
    const word = relevanceWord(score);
    cleaned = cleaned.replace(
      /релевантно\s+(.+?)\s+на\s+0[.,]\d+/gi,
      `релевантность ${word} для $1`,
    );
    cleaned = cleaned.replace(/релевантность\s+на\s+0[.,]\d+/gi, `релевантность ${word}`);
  }
  cleaned = cleaned
    .split(";")
    .filter((part) => !SERVICE_CODE.test(part))
    .join(";");
  cleaned = cleaned.replace(SERVICE_CODE_ALL, "");
  cleaned = cleaned
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/\(\s*\)/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/[;,:]\s*$/g, "")
    .replace(/\s+\./g, ".")
    .trim();
  return cleaned;
}

/** Текст утверждения и его ссылки. Точка после [n], чтобы следующая фраза не слиплась. */
function claimSentence(
  text: string,
  ids: string[] | undefined,
  sources: Source[],
  score: number | undefined,
): string {
  const body = cleanDemoText(text, score).replace(/[.!?…]+$/u, "");
  if (!body) return "";
  const marks = citationMarks(ids, sources);
  return marks ? `${body}. ${marks}.` : `${body}.`;
}

function isSourceQuestion(question: string): boolean {
  return /источник/i.test(question);
}

function sourceList(sources: Source[]): string {
  if (sources.length === 0) return "У этого инсайта нет источников.";
  const index = visibleSources(sources);
  return index.items
    .map((source, position) => {
      const oldNumber = sources.findIndex((item) => item.id === source.id) + 1;
      const date = formatDate(source.published_at);
      const head = [`${position + 1}. ${displaySourceTitle(source)}`];
      if (date) head.push(date);
      let line = head.join(" — ");
      if (source.url) line += `\n${source.url} [${oldNumber}]`;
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

  const score = Number(insight.relevance?.score);
  const parts: string[] = [];
  const summary = cleanDemoText(insight.ai_summary?.text?.trim() ?? "", score);
  if (summary) parts.push(summary);
  const interpretation = insight.interpretation;
  for (const item of (interpretation?.risks ?? []).slice(0, 2)) {
    const sentence = claimSentence(item?.text ?? "", item?.citations, sources, score);
    if (sentence) parts.push(sentence);
  }
  for (const item of (interpretation?.opportunities ?? []).slice(0, 2)) {
    const sentence = claimSentence(item?.text ?? "", item?.citations, sources, score);
    if (sentence) parts.push(sentence);
  }
  return parts.join(" ") || NO_INSIGHT;
}
