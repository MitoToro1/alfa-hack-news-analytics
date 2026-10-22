import type { Impact } from "@/types/insight";

const RUB = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  maximumFractionDigits: 0,
});

/** 1250000 → «1 250 000 ₽». */
export function formatRub(amount: number): string {
  return RUB.format(amount);
}

/** Цвет суммы по типу: риск красный, возможность зелёный, нейтрально серый. */
export const IMPACT_TONE: Record<Impact["type"], string> = {
  risk: "text-risk",
  opportunity: "text-opportunity",
  neutral: "text-muted-foreground",
};

export const IMPACT_LABEL: Record<Impact["type"], string> = {
  risk: "Риск",
  opportunity: "Возможность",
  neutral: "Влияние",
};

export const NEEDS_DATA_FALLBACK = "уточните у клиента";
