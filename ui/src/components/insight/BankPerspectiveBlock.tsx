import type { InsightDetail } from "@/types/insight";

type BankPerspective = InsightDetail["insight"]["bank_perspective"];

/** Позиция Альфа-Банка (синий блок). Если бэк прислал null — блок скрываем целиком. */
export function BankPerspectiveBlock({
  bankPerspective,
}: {
  bankPerspective: BankPerspective | undefined;
}) {
  if (!bankPerspective) return null;
  return (
    <section className="rounded-card bg-bank-soft px-5 py-4 text-sm">
      <p>
        <strong className="font-semibold text-bank">Аналитика Альфа-Банка:</strong>{" "}
        {bankPerspective.analysis}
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
    </section>
  );
}
