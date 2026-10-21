import type { Source } from "@/types/insight";

const BASE = "ml-0.5 rounded bg-muted px-1 text-xs font-medium text-muted-foreground";

/** Ссылка [n] на источник из карточки. Нет такого источника — просто текст. */
export function AnswerCitation({
  number,
  suffix = "",
  sources,
}: {
  number: number;
  /** Точка или запятая сразу после ссылки, без пробела: «[2].» */
  suffix?: string;
  sources: Source[];
}) {
  const label = `[${number}]${suffix}`;
  const source = sources[number - 1];
  if (!source?.url) {
    return (
      <span className={BASE} title={source?.title}>
        {label}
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
      {label}
    </a>
  );
}
