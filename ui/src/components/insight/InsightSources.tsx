import type { Source, SourceType } from "@/types/insight";

const TYPE_TITLE: Record<SourceType, string> = {
  news: "Новость",
  bank_analytics: "Аналитика Альфа-Банка",
  client_data: "Профиль клиента",
};

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
}

/** 18000000000.0 → «18 млрд ₽», миллионы — «850 млн ₽». */
function formatLargeAmounts(text: string): string {
  return text.replace(/(\d{7,}(?:\.\d+)?)(\s*(?:руб(?:лей|ля|\.)?|₽))?/gi, (match, raw: string) => {
    const value = Number(raw);
    if (!Number.isFinite(value)) return match;
    const scaled =
      value >= 1_000_000_000
        ? { amount: value / 1_000_000_000, unit: "млрд" }
        : value >= 1_000_000
          ? { amount: value / 1_000_000, unit: "млн" }
          : null;
    if (!scaled) return match;
    const formatted = scaled.amount.toLocaleString("ru-RU", { maximumFractionDigits: 1 });
    return `${formatted} ${scaled.unit} ₽`;
  });
}

/** Убирает служебные пометки из текста источника. Сам JSON не меняется. */
function cleanSourceText(text: string): string {
  const cleaned = formatLargeAmounts(text)
    .replace(/\(алиас\)/gi, "")
    .replace(/\b[a-z][a-z0-9_]*\s*=\s*\S+/gi, "")
    .replace(/\b(?:no_analytics|fts_flag|bank_perspective|needs_data)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/\(\s*\)/g, "")
    .trim();
  return cleaned;
}

function sourceTitle(source: Source): string {
  const cleaned = cleanSourceText(source.title ?? "");
  if (!cleaned || cleaned.toLowerCase() === "источник") {
    return TYPE_TITLE[source.type] ?? source.type;
  }
  return cleaned;
}

/** Список sources. Сюда ведут метки [1] [2]. Без url строка не становится ссылкой. */
export function InsightSources({ sources }: { sources: Source[] }) {
  if (!sources || sources.length === 0) return null;
  return (
    <section className="rounded-card bg-card p-5" aria-label="Источники">
      <h2 className="mb-3 text-base font-semibold">Источники</h2>
      <ol className="flex flex-col gap-3">
        {sources.map((source, i) => {
          const date = formatDate(source.published_at);
          const title = sourceTitle(source);
          const snippet = source.snippet ? cleanSourceText(source.snippet) : "";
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
