import type { Source } from "@/types/insight";
import { displaySourceTitle } from "@/utils/display-text";
import { visibleSources } from "@/utils/source-index";

interface SourceRefsProps {
  citations: string[];
  sources: Source[];
}

const REF_CLASS = "rounded bg-muted px-1.5 text-xs font-medium text-muted-foreground";

/** Номера источников рядом с выводом. Неизвестные id пропускаем. */
export function SourceRefs({ citations, sources }: SourceRefsProps) {
  const index = visibleSources(sources);
  const seen = new Set<string>();
  const refs = (citations ?? []).flatMap((id) => {
    const canonical = index.canonicalId(id);
    const number = index.numberForId(id);
    if (!canonical || !number || seen.has(canonical)) return [];
    seen.add(canonical);
    const source = sources.find((item) => item.id === canonical);
    return source ? [{ id: canonical, number, source }] : [];
  });

  if (refs.length === 0) return null;
  refs.sort((a, b) => a.number - b.number);

  return (
    <span className="ml-1 inline-flex gap-1 align-middle">
      {refs.map(({ id, number, source }) => (
        <a
          key={id}
          href={`#source-${id}`}
          title={displaySourceTitle(source)}
          className={`${REF_CLASS} hover:bg-alfa-red hover:text-primary-foreground`}
        >
          [{number}]
        </a>
      ))}
    </span>
  );
}
