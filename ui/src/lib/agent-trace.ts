import type { AgentState, TraceStep } from "@/types/insight";

export const STEP_LABELS: Record<AgentState, string> = {
  load_news: "Загружаю новость",
  plan: "Планирую анализ",
  fetch_profile: "Изучаю профиль компании",
  fetch_analytics: "Сверяю с аналитикой Альфа-Банка",
  rank: "Оцениваю важность",
  interpret: "Формулирую выводы",
  critic: "Перепроверяю выводы",
  done: "Готово",
  failed: "Не удалось завершить анализ",
};

export function getStepLabel(step: TraceStep): string {
  return STEP_LABELS[step.state] ?? step.state;
}

export function isFailedStep(step: TraceStep): boolean {
  return (
    step.state === "failed" ||
    step.result_status === "failed" ||
    step.result_status === "error"
  );
}

/**
 * Шаги для показа: служебный "done" убираем, после первого сбоя обрываемся.
 */
export function getDisplaySteps(trace: TraceStep[]): TraceStep[] {
  const steps: TraceStep[] = [];
  for (const step of trace ?? []) {
    if (step.state === "done") continue;
    steps.push(step);
    if (isFailedStep(step)) break;
  }
  return steps;
}

/** Сколько шаг «крутится» на экране: пропорционально duration_ms, но в разумных рамках. */
export function getStepDelayMs(step: TraceStep): number {
  const scaled = (Number(step.duration_ms) || 0) * 0.6;
  return Math.min(1400, Math.max(400, scaled));
}

/** duration_ms → «1,2 с» */
export function formatDuration(ms: number): string {
  const seconds = (Number(ms) || 0) / 1000;
  return `${seconds.toLocaleString("ru-RU", { maximumFractionDigits: 1 })} с`;
}
