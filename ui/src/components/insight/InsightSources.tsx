import { cleanDisplayText, displaySourceTitle } from "@/utils/display-text";
import { visibleSources } from "@/utils/source-index";
import type { Source } from "@/types/insight";

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
}

/** Список sources. Сюда ведут метки [1] [2]. Без url строка не становится ссылкой. */
export function InsightSources({ sources }: { sources: Source[] }) {
  if (!sources || sources.length === 0) return null;
  return (
    <section className="rounded-card bg-card p-5" aria-label="Источники">
      <h2 className="mb-3 text-base font-semibold">Источники</h2>
      <ol className="flex flex-col gap-3">
        {visibleSources(sources).items.map((source, i) => {
          const date = formatDate(source.published_at);
          const title = displaySourceTitle(source);
          const snippet = source.snippet ? cleanDisplayText(source.snippet) : "";
          return (
            <li
              key={source.id}
              id={`source-${source.id}`}
              className="scroll-mt-4 rounded-2xl bg-page p-3 text-sm"
            >
              <div className="font-medium">
                <span className="mr-2 text-muted-foreground">[{i + 1}]</span>
                {source.url ? (
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-bank hover:underline"
                  >
                    {title}
                  </a>
                ) : (
                  <span>{title}</span>
                )}
              </div>
              {date ? <p className="mt-1 text-xs text-muted-foreground">{date}</p> : null}
              {snippet ? (
                <p className="mt-1 text-sm text-muted-foreground">{snippet}</p>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
