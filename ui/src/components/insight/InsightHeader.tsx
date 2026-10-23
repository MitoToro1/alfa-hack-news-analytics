import { cleanDisplayText } from "@/utils/display-text";

interface InsightHeaderProps {
  title: string;
  companyName?: string;
}

/** Белая шапка инсайта с красной полосой сверху. */
export function InsightHeader({ title, companyName }: InsightHeaderProps) {
  return (
    <header className="rounded-card border-t-4 border-alfa-red bg-card px-6 py-5">
      <p className="text-xs font-bold tracking-wide text-alfa-red uppercase">
        {companyName ? `Инсайт · ${companyName}` : "Инсайт"}
      </p>
      <h1 className="mt-2 text-2xl leading-tight font-bold">{cleanDisplayText(title)}</h1>
    </header>
  );
}
