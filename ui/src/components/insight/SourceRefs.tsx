import type { Source } from "@/types/insight";

interface SourceRefsProps {
  citations: string[];
  sources: Source[];
}

const REF_CLASS = "rounded bg-muted px-1.5 text-xs font-medium text-muted-foreground";

/** Номера источников рядом с выводом. Неизвестные id пропускаем. */
export function SourceRefs({ citations, sources }: SourceRefsProps) {
  const refs = (citations ?? [])
    .map((id) => ({ id, index: sources.findIndex((s) => s.id === id) }))
    .filter((r) => r.index >= 0);

  if (refs.length === 0) return null;

  return (
    <span className="ml-1 inline-flex gap-1 align-middle">
      {refs.map(({ id, index }) => {
        const source = sources[index];
        return (
          <a
            key={id}
            href={`#source-${id}`}
            title={source.title}
            className={`${REF_CLASS} hover:bg-alfa-red hover:text-primary-foreground`}
          >
            [{index + 1}]
          </a>
        );
      })}
    </span>
  );
}
