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

/**
 * Крупная сумма влияния: +750000 → «+750 тыс ₽», −6000000 → «−6 млн ₽».
 * Знак плюс у положительных, минус у отрицательных.
 */
export function formatImpactAmount(amount: number): string {
  const sign = amount > 0 ? "+" : amount < 0 ? "−" : "";
  const abs = Math.abs(amount);
  const scaled =
    abs >= 1_000_000
      ? { value: abs / 1_000_000, unit: "млн ₽" }
      : abs >= 1_000
        ? { value: abs / 1_000, unit: "тыс ₽" }
        : { value: abs, unit: "₽" };
  const digits = Number.isInteger(scaled.value) ? 0 : 1;
  const formatted = scaled.value.toLocaleString("ru-RU", { maximumFractionDigits: digits });
  return `${sign}${formatted} ${scaled.unit}`;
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
