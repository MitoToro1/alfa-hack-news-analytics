// Только типы фронта, которых нет в контракте команды.
// Типы инсайтов и trace (InsightCard, InsightDetail, TraceStep…) живут в
// src/types/insight.ts — их не дублируем.

/** Ответ агента. Ссылки на источники — маркеры [1], [2] прямо в тексте
 *  (номер = порядковый номер в InsightDetail.insight.sources). */
export interface AgentAnswer {
  text: string;
}
