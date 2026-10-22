import { featureLabel } from "./feature-labels";

/** «Совпало:» — только если бэк прислал matched_features. */
export function MatchedFeatures({ codes }: { codes: string[] | undefined }) {
  if (!codes || codes.length === 0) return null;
  return (
    <div className="mt-3">
      <p className="text-xs font-medium text-muted-foreground">Совпало:</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {codes.map((code) => (
          <li key={code} className="rounded-full bg-bank-soft px-3 py-1 text-xs font-medium text-bank">
            {featureLabel(code)}
          </li>
        ))}
      </ul>
    </div>
  );
}
