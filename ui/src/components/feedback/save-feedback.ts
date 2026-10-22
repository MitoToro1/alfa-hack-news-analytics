// Единственное место, куда уходит оценка.
// Сейчас пишем в localStorage. Когда появится эндпоинт команды,
// вызывать его отсюда же — компоненты не менять.

export type FeedbackVote = "useful" | "not_for_us";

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
  reason: FeedbackReason | null;
}

const listeners = new Set<() => void>();

function storageKey(insightId: string, clientId?: string): string {
  return clientId ? `feedback:${clientId}:${insightId}` : `feedback:${insightId}`;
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

/** Сырая строка из localStorage. Пустая строка — выбора нет. На сервере не вызывается. */
export function feedbackSnapshot(insightId?: string, clientId?: string): string {
  if (!insightId || typeof window === "undefined") return "";
  try {
    return localStorage.getItem(storageKey(insightId, clientId)) ?? "";
  } catch {
    return "";
  }
}

function isVote(value: unknown): value is FeedbackVote {
  return value === "useful" || value === "not_for_us";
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
    const vote = (parsed as { vote?: unknown }).vote;
    const reason = (parsed as { reason?: unknown }).reason;
    if (!isVote(vote)) return null;
    return { vote, reason: isReason(reason) ? reason : null };
  } catch {
    return null;
  }
}

export function saveFeedback(payload: FeedbackPayload): void {
  if (typeof window === "undefined") return;
  try {
    const key = storageKey(payload.insightId, payload.clientId);
    if (!payload.vote) {
      localStorage.removeItem(key);
    } else {
      const stored: StoredFeedback = {
        vote: payload.vote,
        reason: payload.vote === "not_for_us" ? payload.reason : null,
      };
      localStorage.setItem(key, JSON.stringify(stored));
    }
    emit();
  } catch {
    // Приватный режим или переполненное хранилище: выбор остаётся на экране.
  }
}
