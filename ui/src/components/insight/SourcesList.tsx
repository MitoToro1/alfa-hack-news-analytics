import type { Source, SourceType } from "@/types/insight";

const TYPE_LABELS: Record<SourceType, string> = {
  news: "Новость",
  bank_analytics: "Аналитика банка",
  client_data: "Данные клиента",
};

export function SourcesList({ sources }: { sources: Source[] }) {
  if (!sources || sources.length === 0) {
    return <p className="text-sm text-muted-foreground">Источников нет.</p>;
  }
  return (
    <ol className="flex flex-col gap-3 text-sm">
      {sources.map((source, i) => (
        <li key={source.id} className="flex gap-2">
          <span className="w-5 shrink-0 text-muted-foreground">{i + 1}.</span>
          <div className="min-w-0">
            {source.url ? (
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-alfa-red hover:underline"
              >
                {source.title}
              </a>
            ) : (
              <span>{source.title}</span>
            )}
            <span className="ml-2 text-xs text-muted-foreground">
              {TYPE_LABELS[source.type] ?? source.type}
            </span>
            {source.snippet ? (
              <p className="mt-0.5 text-xs text-muted-foreground">
                «{source.snippet}»
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
