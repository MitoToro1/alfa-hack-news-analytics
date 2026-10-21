import type { InsightDetail } from "@/types/insight";
import { InsightSection } from "./InsightSection";

type BankPerspective = InsightDetail["insight"]["bank_perspective"];

/** Позиция Альфа-Банка. Если бэк прислал null — блок скрываем целиком. */
export function BankPerspectiveBlock({
  bankPerspective,
}: {
  bankPerspective: BankPerspective | undefined;
}) {
  if (!bankPerspective) return null;
  return (
    <InsightSection title="Позиция Альфа-Банка" tone="bank" tag="Аналитика банка">
      <p className="text-sm">{bankPerspective.analysis}</p>
      {bankPerspective.source_url ? (
        <a
          href={bankPerspective.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-block text-xs text-alfa-red hover:underline"
        >
          Материал банка →
        </a>
      ) : null}
    </InsightSection>
  );
}
