// В контракте нет поля «важность», есть relevance_score (0..1).
// Метку важности для ленты считаем из него в одном месте.

export type Importance = "high" | "medium" | "low";

/** Порог агента: score < 0.3 — вердикт «irrelevant» (backend/agent/llm.py). */
export const LOW_RELEVANCE_THRESHOLD = 0.3;

export function isLowRelevance(score: number | null | undefined): boolean {
  return typeof score === "number" && score < LOW_RELEVANCE_THRESHOLD;
}

export function getImportance(score: number): Importance {
  if (score >= 0.75) return "high";
  if (score >= 0.5) return "medium";
  return "low";
}
