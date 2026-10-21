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
        return source.url ? (
          <a
            key={id}
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            title={source.title}
            className={`${REF_CLASS} hover:bg-alfa-red hover:text-primary-foreground`}
          >
            {index + 1}
          </a>
        ) : (
          <span key={id} title={source.title} className={REF_CLASS}>
            {index + 1}
          </span>
        );
      })}
    </span>
  );
}
