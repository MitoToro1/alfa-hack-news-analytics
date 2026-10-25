// Единственное место, куда уходит оценка.
// Сейчас пишем в localStorage. Когда появится эндпоинт команды,
// вызывать его отсюда же — компоненты не менять.

export type FeedbackVote = "up" | "down";

export type FeedbackReason = "not_my_industry" | "already_know" | "not_interesting";

export const FEEDBACK_REASONS: { id: FeedbackReason; label: string }[] = [
  { id: "not_my_industry", label: "Не моя отрасль" },
  { id: "already_know", label: "Уже знаю" },
  { id: "not_interesting", label: "Неинтересно" },
];

export interface FeedbackPayload {
  insightId: string;
  clientId?: string;
  vote: FeedbackVote | null;
  reason: FeedbackReason | null;
}

interface StoredFeedback {
  vote: FeedbackVote;
  /** Когда нажали, ISO-строка. */
  at: string;
  reason: FeedbackReason | null;
}

const listeners = new Set<() => void>();

/** Без client_id оценка лежит под `feedback:default:<insight_id>`. */
function storageKey(insightId: string, clientId?: string): string {
  return `feedback:${clientId || "default"}:${insightId}`;
}

function emit(): void {
  listeners.forEach((listener) => listener());
}

/** Подписка на изменения оценок в этой вкладке и в других. */
export function subscribeFeedback(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = () => listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Сырая строка из localStorage. Сначала ключ с client_id, потом default —
 * так лента и инсайт видят один и тот же выбор. Пустая строка — выбора нет.
 */
export function feedbackSnapshot(insightId?: string, clientId?: string): string {
  if (!insightId || typeof window === "undefined") return "";
  try {
    const own = clientId ? localStorage.getItem(storageKey(insightId, clientId)) : null;
    return own ?? localStorage.getItem(storageKey(insightId)) ?? "";
  } catch {
    return "";
  }
}

function isVote(value: unknown): value is FeedbackVote {
  return value === "up" || value === "down";
}

function voteFromStored(value: unknown): FeedbackVote | null {
  if (isVote(value)) return value;
  if (value === "useful") return "up";
  if (value === "not_for_us") return "down";
  return null;
}

function isReason(value: unknown): value is FeedbackReason {
  return FEEDBACK_REASONS.some((item) => item.id === value);
}

/** Разбор строки из feedbackSnapshot. Пустая и битая строка — null. */
export function parseFeedback(raw: string): StoredFeedback | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as { vote?: unknown; at?: unknown; reason?: unknown };
    const vote = voteFromStored(record.vote);
    if (!vote) return null;
    return {
      vote,
      at: typeof record.at === "string" ? record.at : "",
      reason: isReason(record.reason) ? record.reason : null,
    };
  } catch {
    return null;
  }
}

export function saveFeedback(payload: FeedbackPayload): void {
  if (typeof window === "undefined") return;
  try {
    const key = storageKey(payload.insightId, payload.clientId);
    if (!payload.vote) {
      // Снимаем и default, иначе старая оценка вернулась бы через запасной ключ.
      localStorage.removeItem(key);
      localStorage.removeItem(storageKey(payload.insightId));
    } else {
      const stored: StoredFeedback = {
        vote: payload.vote,
        at: new Date().toISOString(),
        reason: payload.vote === "down" ? payload.reason : null,
      };
      localStorage.setItem(key, JSON.stringify(stored));
    }
    emit();
  } catch {
    // Приватный режим или переполненное хранилище: выбор остаётся на экране.
  }
}
