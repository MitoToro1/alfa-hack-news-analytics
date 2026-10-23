import { cn } from "@/lib/utils";
import type { ClaimType } from "@/types/insight";

/** Три слоя: факт — серый, аналитика банка — синий, вывод AI — фиолетовый. */
export const CLAIM_STYLES: Record<
  ClaimType,
  { label: string; className: string; dot: string }
> = {
  fact: {
    label: "Факт",
    className: "bg-muted text-muted-foreground border-border",
    dot: "bg-muted-foreground",
  },
  bank_analytics: {
    label: "Банк",
    className: "bg-bank-soft text-bank border-bank/30",
    dot: "bg-bank",
  },
  ai_inference: {
    label: "AI",
    className: "bg-ai-soft text-ai border-ai/30",
    dot: "bg-ai",
  },
};

/** Цветная метка: чьё это утверждение — факт, банк или модель. */
export function ClaimBadge({ claimType }: { claimType: ClaimType }) {
  const style = CLAIM_STYLES[claimType];
  if (!style) return null;
  return (
    <>
      <span
        className={cn(
          "mr-2 inline-block rounded border px-1.5 text-xs font-medium align-middle",
          style.className,
        )}
      >
        {style.label}
      </span>{" "}
    </>
  );
}
