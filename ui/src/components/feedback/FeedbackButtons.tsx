"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

type Vote = "useful" | "not_for_us";

interface FeedbackButtonsProps {
  /** На чём лежат кнопки: на белой карточке или на сером фоне страницы. */
  surface?: "card" | "page";
  className?: string;
}

const BASE =
  "h-9 rounded-full px-4 text-sm font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

/**
 * «Полезно / Не про нас». Пока бэк не принимает оценки, кнопки только
 * меняют внешний вид: повторное нажатие снимает выбор.
 */
export function FeedbackButtons({ surface = "card", className }: FeedbackButtonsProps) {
  const [vote, setVote] = useState<Vote | null>(null);
  const toggle = (next: Vote) => setVote((current) => (current === next ? null : next));

  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      <button
        type="button"
        aria-pressed={vote === "useful"}
        onClick={() => toggle("useful")}
        className={cn(
          BASE,
          vote === "useful"
            ? "bg-opportunity text-white"
            : "bg-opportunity-soft text-opportunity hover:brightness-95",
        )}
      >
        Полезно
      </button>
      <button
        type="button"
        aria-pressed={vote === "not_for_us"}
        onClick={() => toggle("not_for_us")}
        className={cn(
          BASE,
          vote === "not_for_us"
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
  );
}
