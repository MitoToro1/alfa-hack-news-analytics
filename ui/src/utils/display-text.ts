import type { Source, SourceType } from "@/types/insight";
import { maskClientMentions } from "@/utils/client-label";

const TYPE_TITLE: Record<SourceType, string> = {
  news: "Новость",
  bank_analytics: "Аналитика Альфа-Банка",
  client_data: "Профиль клиента",
};

function scaleAmount(value: number): string | null {
  if (!Number.isFinite(value) || value < 1_000_000) return null;
  const scaled =
    value >= 1_000_000_000
      ? { amount: value / 1_000_000_000, unit: "млрд" }
      : { amount: value / 1_000_000, unit: "млн" };
  const formatted = scaled.amount.toLocaleString("ru-RU", { maximumFractionDigits: 1 });
  return `${formatted} ${scaled.unit} ₽`;
}

/** 18000000000.0 руб. и «412 000 000 ₽» → «18 млрд ₽» / «412 млн ₽». */
function formatLargeAmounts(text: string): string {
  const money = "(\\s*(?:руб(?:лей|ля|\\.)?|₽))?";
  const apply = (input: string, pattern: RegExp, pick: (raw: string) => number) =>
    input.replace(pattern, (match, raw: string) => {
      const scaled = scaleAmount(pick(raw));
      return scaled ?? match;
    });
  let result = apply(
    text,
    new RegExp(`(\\d{1,3}(?:[ \\u00A0]\\d{3})+)${money}`, "gi"),
    (raw) => Number(raw.replace(/[ \u00A0]/g, "")),
  );
  result = apply(result, new RegExp(`(\\d{7,}(?:\\.\\d+)?)${money}`, "gi"), (raw) => Number(raw));
  return result;
}

/** Служебные слова агента → обычная речь. JSON не меняется. */
function replaceServiceWords(text: string): string {
  let cleaned = text;
  cleaned = cleaned.replace(/зафиксировать\s+impact\.amount_rub\.?/gi, "зафиксировать сумму эффекта");
  cleaned = cleaned.replace(/\bimpact\.amount_rub\b/gi, "");
  cleaned = cleaned.replace(/\bopportunities\b/gi, "возможности");
  cleaned = cleaned.replace(/в разделе возможности/gi, "в разделе «Возможности»");
  cleaned = cleaned.replace(/FTS-флаг/gi, "признак ВЭД");
  cleaned = cleaned.replace(/\bimpact\b/gi, "эффект");
  cleaned = cleaned.replace(
    /(^|[^A-Za-zА-Яа-яЁё])(расч[её]т|оценка|сумма|размер)\s+эффект(?![A-Za-zА-Яа-яЁё])/gi,
    "$1$2 эффекта",
  );
  cleaned = cleaned.replace(
    /статус(?:\s+инсайта)?(?:\s+понижен\s+до|\s*[—–-])?\s*partial/gi,
    "разбор помечен как неполный",
  );
  cleaned = cleaned.replace(/\(\s*score\s+[0-9]+(?:[.,][0-9]+)?\s*\)/gi, "");
  cleaned = cleaned.replace(
    /(релевантна|релевантность|не задана)\s*\(\s*0[.,]\d+\s*\)/gi,
    "$1",
  );
  cleaned = cleaned.replace(/\(\s*null\s*\)/gi, "");
  cleaned = cleaned.replace(
    /Наличие\s+(?:fts_flag\s*=\s*(?:true|да)|ВЭД)\s+и\s+ВЭД-направления\s+на\s+Китай/gi,
    "Наличие ВЭД с Китаем",
  );
  cleaned = cleaned.replace(/\bfts_flag\s*=\s*(?:true|да)\b/gi, "ВЭД");
  cleaned = cleaned.replace(/доходность золото/gi, "доходность золота");
  cleaned = cleaned.replace(/ставка депозита/gi, "ставка по депозиту");
  return cleaned;
}

/** «Профиль клиента X / X» и «X — профиль клиента X» → одна подпись. */
function collapseProfileLine(line: string): string {
  if (!/профиль клиента/i.test(line)) return line;
  const marker = line.match(/^(\d+\.\s+)/);
  const body = marker ? line.slice(marker[1].length) : line;
  if (!/профиль клиента/i.test(body)) return line;
  const rest = body
    .replace(/профиль клиента/gi, "")
    .replace(/компани(?:ей|[яюеи])\s+[А-ЯЁ]/gi, "")
    .replace(/[\s«»"'/:—–\-·.,]+/g, "");
  if (rest.length > 0) return line;
  const letter = body.match(/компани(?:ей|[яюеи])\s+([А-ЯЁ])/i);
  const title = letter ? `Профиль клиента: компания ${letter[1].toUpperCase()}` : "Профиль клиента";
  return marker ? `${marker[1]}${title}` : title;
}

/** Скрывает служебные коды в тексте на экране. JSON не меняется. */
export function cleanDisplayText(text: string): string {
  if (!text) return "";
  let cleaned = formatLargeAmounts(text);
  cleaned = cleaned.replace(/([а-яё]+)_([а-яё]+)/gi, "$1 $2");
  cleaned = cleaned.replace(/([а-яё]+)_([а-яё]+)/gi, "$1 $2");
  cleaned = replaceServiceWords(cleaned);
  cleaned = cleaned.replace(/\(алиас\)/gi, "");
  cleaned = cleaned.replace(/\([^)]*\b[a-z]+_[a-z0-9_]+\b[^)]*\)/gi, "");
  cleaned = cleaned.replace(/\(?\bnews_\d+\b\)?/gi, "");
  cleaned = cleaned.replace(/\b[a-z][a-z0-9_]*\s*=\s*\S+/gi, "");
  cleaned = cleaned.replace(
    /\b(?:no_analytics|fts_flag|bank_perspective|bank_analytics|needs_data)\b/gi,
    "",
  );
  cleaned = cleaned.replace(/\btrue\b/gi, "да").replace(/\bfalse\b/gi, "нет");
  cleaned = cleaned.replace(
    /(?:^|\s)(?:в|на|по|из|для|с|к|о)\s+(?=не(?:\s|[,.;:—-]|$))/gi,
    " ",
  );
  cleaned = cleaned
    .replace(/\(\s*\)/g, "")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/:\s*(?=[,.)])/g, "")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/\s{2,}/g, " ")
    .replace(/\.\s+(?=\[\d+\])/g, " ")
    .trim();
  return maskClientMentions(cleaned)
    .split("\n")
    .map((line) => collapseProfileLine(line.trim()))
    .join("\n");
}

/** Подпись шага в чате. Сырой итог инструмента («news:news_001», «score=0.95») не показываем. */
export function humanStepNote(summary: string | undefined): string | undefined {
  const cleaned = cleanDisplayText(summary ?? "");
  if (!cleaned || !/[а-яё]/i.test(cleaned)) return undefined;
  return cleaned;
}

export function displaySourceTitle(source: Pick<Source, "title" | "type">): string {
  const cleaned = cleanDisplayText(source.title ?? "");
  if (!cleaned || cleaned.toLowerCase() === "источник") {
    return TYPE_TITLE[source.type] ?? source.type;
  }
  return cleaned;
}
