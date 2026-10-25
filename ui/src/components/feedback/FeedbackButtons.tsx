"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import {
  FEEDBACK_REASONS,
  feedbackSnapshot,
  parseFeedback,
  saveFeedback,
  subscribeFeedback,
  type FeedbackReason,
  type FeedbackVote,
} from "./save-feedback";

const emptySnapshot = () => "";

interface FeedbackButtonsProps {
  /** На чём лежат кнопки: на белой карточке или на сером фоне страницы. */
  surface?: "card" | "page";
  className?: string;
  /** Без id выбор живёт только до обновления страницы. */
  insightId?: string;
  clientId?: string;
}

const BASE =
  "h-9 rounded-full px-4 text-sm font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

/**
 * «Полезно / Не про нас». Повторное нажатие снимает выбор, другое — переключает.
 * Если передан insightId, выбор читается и пишется через saveFeedback.
 */
export function FeedbackButtons({
  surface = "card",
  className,
  insightId,
  clientId,
}: FeedbackButtonsProps) {
  // На сервере и при гидрации снимок пустой. После неё читаем localStorage.
  const getSnapshot = useCallback(
    () => feedbackSnapshot(insightId, clientId),
    [insightId, clientId],
  );
  const raw = useSyncExternalStore(subscribeFeedback, getSnapshot, emptySnapshot);
  const saved = insightId ? parseFeedback(raw) : null;

  // Пока пользователь не нажал, показываем то, что уже лежит в localStorage.
  const scopeKey = `${clientId ?? ""}:${insightId ?? ""}`;
  const [scope, setScope] = useState(scopeKey);
  const [picked, setPicked] = useState(false);
  const [localVote, setLocalVote] = useState<FeedbackVote | null>(null);
  const [localReason, setLocalReason] = useState<FeedbackReason | null>(null);
  if (scope !== scopeKey) {
    setScope(scopeKey);
    setPicked(false);
    setLocalVote(null);
    setLocalReason(null);
  }
  const vote = scope === scopeKey && picked ? localVote : (saved?.vote ?? null);
  const reason = scope === scopeKey && picked ? localReason : (saved?.reason ?? null);

  function apply(nextVote: FeedbackVote | null, nextReason: FeedbackReason | null) {
    setPicked(true);
    setLocalVote(nextVote);
    setLocalReason(nextReason);
    if (!insightId) return;
    saveFeedback({ insightId, clientId, vote: nextVote, reason: nextReason });
  }

  function onVote(next: FeedbackVote) {
    if (vote === next) {
      apply(null, null);
      return;
    }
    apply(next, null);
  }

  function onReason(next: FeedbackReason) {
    apply("down", reason === next ? null : next);
  }

  return (
    <div className={cn(className, "relative z-20")}>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={vote === "up"}
          onClick={() => onVote("up")}
          className={cn(
            BASE,
            vote === "up"
              ? "bg-opportunity text-white"
              : "bg-opportunity-soft text-opportunity hover:brightness-95",
          )}
        >
          Полезно
        </button>
        <button
          type="button"
          aria-pressed={vote === "down"}
          onClick={() => onVote("down")}
          className={cn(
            BASE,
            vote === "down"
              ? "bg-foreground text-background"
              : cn(
                  "text-foreground hover:brightness-95",
                  surface === "card" ? "bg-page" : "bg-card",
                ),
          )}
        >
          Не про нас
        </button>
      </div>

      {vote === "down" ? (
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Почему не про нас">
          {FEEDBACK_REASONS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={reason === item.id}
              onClick={() => onReason(item.id)}
              className={cn(
                "h-8 rounded-full px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                reason === item.id
                  ? "bg-foreground text-background"
                  : cn(
                      "text-foreground hover:brightness-95",
                      surface === "card" ? "bg-page" : "bg-card",
                    ),
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}

      {vote ? (
        <p className="mt-2 text-xs text-muted-foreground">Спасибо, учтём</p>
      ) : null}
    </div>
  );
}
