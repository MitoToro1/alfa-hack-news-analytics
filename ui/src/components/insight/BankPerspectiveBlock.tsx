import { cleanDisplayText } from "@/utils/display-text";
import type { InsightDetail } from "@/types/insight";

type BankPerspective = InsightDetail["insight"]["bank_perspective"];

/**
 * Позиция Альфа-Банка (синий блок). Если бэк прислал null — серый блок:
 * старая фраза, либо пояснение, если ниже есть пункты «Банк».
 */
export function BankPerspectiveBlock({
  bankPerspective,
  hasBankItems = false,
}: {
  bankPerspective: BankPerspective | undefined;
  hasBankItems?: boolean;
}) {
  if (!bankPerspective) {
    return (
      <section className="rounded-card border border-border bg-muted px-5 py-4 text-sm text-muted-foreground">
        {hasBankItems
          ? "Отдельной позиции банка нет, ниже — выводы с опорой на материалы ЦМИ"
          : "Позиции банка по этой новости нет"}
      </section>
    );
  }
  return (
    <section className="rounded-card bg-bank-soft px-5 py-4 text-sm">
      <p>
        <strong className="font-semibold text-bank">Аналитика Альфа-Банка:</strong>{" "}
        {cleanDisplayText(bankPerspective.analysis)}
      </p>
      {bankPerspective.source_url ? (
        <a
          href={bankPerspective.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-block text-xs font-medium text-bank hover:underline"
        >
          Материал банка →
        </a>
      ) : null}
      {bankPerspective.source_title ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Источник: {cleanDisplayText(bankPerspective.source_title)}
        </p>
      ) : null}
    </section>
  );
}
