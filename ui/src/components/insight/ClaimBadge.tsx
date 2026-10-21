import { cn } from "@/lib/utils";
import type { ClaimType } from "@/types/insight";

const CLAIM_STYLES: Record<ClaimType, { label: string; className: string }> = {
  fact: { label: "Факт", className: "bg-fact-soft text-fact border-fact/30" },
  bank_analytics: {
    label: "Банк",
    className: "bg-alfa-red-soft text-alfa-red border-alfa-red/30",
  },
  ai_inference: { label: "AI", className: "bg-ai-soft text-ai border-ai/30" },
};

/** Цветная метка: чьё это утверждение — факт, банк или модель. */
export function ClaimBadge({ claimType }: { claimType: ClaimType }) {
  const style = CLAIM_STYLES[claimType];
  if (!style) return null;
  return (
    <span
      className={cn(
        "mr-2 inline-block rounded border px-1.5 text-xs font-medium align-middle",
        style.className,
      )}
    >
      {style.label}
    </span>
  );
}
