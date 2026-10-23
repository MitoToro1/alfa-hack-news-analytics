import type { Source, SourceType } from "@/types/insight";

const TYPE_TITLE: Record<SourceType, string> = {
  news: "Новость",
  bank_analytics: "Аналитика Альфа-Банка",
  client_data: "Профиль клиента",
};

/** 18000000000.0 руб. → «18 млрд ₽». */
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

/** Скрывает служебные коды в тексте на экране. JSON не меняется. */
export function cleanDisplayText(text: string): string {
  if (!text) return "";
  let cleaned = formatLargeAmounts(text);
  cleaned = cleaned.replace(/\(алиас\)/gi, "");
  cleaned = cleaned.replace(/\(?\bnews_\d+\b\)?/gi, "");
  cleaned = cleaned.replace(/\b[a-z][a-z0-9_]*\s*=\s*\S+/gi, "");
  cleaned = cleaned.replace(
    /\b(?:no_analytics|fts_flag|bank_perspective|bank_analytics|needs_data)\b/gi,
    "",
  );
  cleaned = cleaned.replace(/\btrue\b/gi, "да").replace(/\bfalse\b/gi, "нет");
  cleaned = cleaned
    .replace(/\(\s*\)/g, "")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/:\s*(?=[,.)])/g, "")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned;
}

export function displaySourceTitle(source: Pick<Source, "title" | "type">): string {
  const cleaned = cleanDisplayText(source.title ?? "");
  if (!cleaned || cleaned.toLowerCase() === "источник") {
    return TYPE_TITLE[source.type] ?? source.type;
  }
  return cleaned;
}
