import { CLAIM_STYLES } from "./ClaimBadge";
import type { ClaimType } from "@/types/insight";

const ORDER: ClaimType[] = ["fact", "bank_analytics", "ai_inference"];

const MEANING: Record<ClaimType, string> = {
  fact: "факт",
  bank_analytics: "аналитика банка",
  ai_inference: "вывод AI",
};

/** Подсказка, что значат цвета меток: факт, банк, AI. */
export function ClaimLegend() {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs text-muted-foreground" aria-label="Что значат цвета меток">
      {ORDER.map((type) => (
        <li key={type} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={`size-2.5 rounded-full ${CLAIM_STYLES[type].dot}`} />
          {MEANING[type]}
        </li>
      ))}
    </ul>
  );
}
