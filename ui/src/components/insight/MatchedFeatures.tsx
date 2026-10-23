import { featureLabel } from "@/utils/feature-labels";

/** «Совпало:» — только известные коды. Неизвестный код не показываем. */
export function MatchedFeatures({ codes }: { codes: string[] | undefined }) {
  const labels = (codes ?? [])
    .map((code) => ({ code, label: featureLabel(code) }))
    .filter((item): item is { code: string; label: string } => Boolean(item.label));
  if (labels.length === 0) return null;
  return (
    <div className="mt-3">
      <p className="text-xs font-medium text-muted-foreground">Совпало:</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {labels.map((item) => (
          <li key={item.code} className="rounded-full bg-bank-soft px-3 py-1 text-xs font-medium text-bank">
            {item.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
