import { featureLabel } from "@/utils/feature-labels";

/** Бейдж «Совпало: кредит + депозит» для карточки ленты. Нет признаков — не показываем. */
export function MatchedBadge({ codes }: { codes: string[] | undefined }) {
  const labels = (codes ?? []).map(featureLabel).filter((label): label is string => Boolean(label));
  if (labels.length === 0) return null;
  return (
    <p className="w-fit rounded-full bg-bank-soft px-3 py-1 text-xs font-medium text-bank">
      Совпало: {labels.join(" + ")}
    </p>
  );
}
