import { featureLabel } from "./feature-labels";

/** Бейдж «Совпало: кредит + депозит» для карточки ленты. Нет признаков — не показываем. */
export function MatchedBadge({ codes }: { codes: string[] | undefined }) {
  if (!codes || codes.length === 0) return null;
  return (
    <p className="w-fit rounded-full bg-bank-soft px-3 py-1 text-xs font-medium text-bank">
      Совпало: {codes.map(featureLabel).join(" + ")}
    </p>
  );
}
