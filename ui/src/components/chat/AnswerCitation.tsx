import type { Source } from "@/types/insight";

const BASE = "ml-0.5 rounded bg-muted px-1 text-xs font-medium text-muted-foreground";

/** Ссылка [n] на источник из карточки. Нет такого источника — просто текст. */
export function AnswerCitation({
  number,
  sources,
}: {
  number: number;
  sources: Source[];
}) {
  const source = sources[number - 1];
  if (!source?.url) {
    return (
      <span className={BASE} title={source?.title}>
        [{number}]
      </span>
    );
  }
  return (
    <a
      href={source.url}
      target="_blank"
      rel="noopener noreferrer"
      title={source.title}
      className={`${BASE} hover:bg-alfa-red hover:text-primary-foreground`}
    >
      [{number}]
    </a>
  );
}
