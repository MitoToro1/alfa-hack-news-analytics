import type { Source, SourceType } from "@/types/insight";
import { clientProfileTitle, maskClientMentions } from "@/utils/client-label";

const HIDDEN = "\uE000";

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
  cleaned = cleaned.replace(/\bimpact\.amount_rub\b/gi, HIDDEN);
  cleaned = cleaned.replace(/в\s+client_context\s+нет\s+данных/gi, "нет данных клиента");
  cleaned = cleaned.replace(/«\s*в\s+client_context\s*»/gi, "в данных клиента");
  cleaned = cleaned.replace(/(^|[^A-Za-zА-Яа-яЁё])в\s+client_context\b/gi, "$1в данных клиента");
  cleaned = cleaned.replace(/\bopportunities\b/gi, "возможности");
  cleaned = cleaned.replace(/\bopportunity\b/gi, "возможность");
  cleaned = cleaned.replace(/\bhigh-tech\b/gi, "высокотехнологичному сектору");
  cleaned = cleaned.replace(/в разделе возможност(?:ь|и)/gi, "в разделе «Возможности»");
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
  cleaned = cleaned.replace(/\(\s*score\s+[0-9]+(?:[.,][0-9]+)?\s*\)/gi, HIDDEN);
  cleaned = cleaned.replace(/\(\s*relevance\s+[0-9.,]+\s*\)/gi, HIDDEN);
  cleaned = cleaned.replace(
    /(релевантна|релевантность|не задана)\s*\(\s*0[.,]\d+\s*\)/gi,
    "$1",
  );
  cleaned = cleaned.replace(/\(\s*null\s*\)/gi, HIDDEN);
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
  let cleaned = text.replace(/\blow_(?:_+|relevance_)score\b[ \t]*:[ \t]*/gi, "Релевантность ");
  cleaned = formatLargeAmounts(cleaned);
  cleaned = cleaned.replace(/\bloan_portfolio_rub\b/gi, "кредитный портфель");
  cleaned = cleaned.replace(/\bloan_floating_rate_share\b/gi, "доля плавающей ставки");
  cleaned = cleaned.replace(/\bai_inference\b/gi, "вывод AI");
  cleaned = cleaned.replace(/\bincoming\b/gi, "входящие");
  cleaned = cleaned.replace(/\boutgoing\b/gi, "исходящие");
  cleaned = cleaned.replace(/\bvs\.?(?=\s|$)/gi, "против");
  cleaned = cleaned.replace(/\bActions\b/g, "«Что можно сделать»");
  cleaned = cleaned.replace(/\bRisks\b/g, "«Риски»");
  cleaned = cleaned.replace(
    /\(\s*(?:fact|impact|reasoning|алиас|[a-z][a-z0-9]*(?:_[a-z0-9]+)+)\s*\)/gi,
    "",
  );
  cleaned = cleaned.replace(
    /\b(?:matched_features|reasoning|impact|fact)\b[ \t]*[:—–-][ \t]*/gi,
    "",
  );
  cleaned = cleaned.replace(
    /\b(?!SYN_\d)[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b[ \t]*[:—–-][ \t]*/gi,
    "",
  );
  cleaned = cleaned.replace(/\b(?:fact|reasoning|matched_features)\b/gi, "");
  cleaned = cleaned.replace(/([а-яё]+)_([а-яё]+)/gi, "$1 $2");
  cleaned = cleaned.replace(/([а-яё]+)_([а-яё]+)/gi, "$1 $2");
  cleaned = replaceServiceWords(cleaned);
  cleaned = cleaned.replace(/\(алиас\)/gi, "");
  cleaned = cleaned.replace(/\([^)]*\b[a-z]+_[a-z0-9_]+\b[^)]*\)/gi, HIDDEN);
  cleaned = cleaned.replace(/\(?\bnews_\d+\b\)?/gi, HIDDEN);
  cleaned = cleaned.replace(/\b[a-z][a-z0-9_]*\s*=\s*\S+/gi, HIDDEN);
  cleaned = cleaned.replace(
    /\b(?:no_analytics|fts_flag|bank_perspective|bank_analytics|needs_data)\b/gi,
    HIDDEN,
  );
  cleaned = cleaned.replace(/\btrue\b/gi, "да").replace(/\bfalse\b/gi, "нет");
  cleaned = dropHidden(cleaned);
  cleaned = cleaned.replace(
    /(?:^|\s)(?:в|на|по|из|для|с|к|о)\s+(?=не(?:\s|[,.;:—-]|$))/gi,
    " ",
  );
  cleaned = cleaned
    .replace(/\([ \t]*\)/g, "")
    .replace(/[ \t]+([,.;:])/g, "$1")
    .replace(/:[ \t]*(?=[,.)])/g, "")
    .replace(/\([ \t]+/g, "(")
    .replace(/[ \t]+\)/g, ")")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\.[ \t]+(?=\[\d+\])/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  cleaned = maskClientMentions(cleaned);
  cleaned = lowercaseNe(cleaned);
  cleaned = decimalComma(cleaned);
  cleaned = cleaned.replace(/\.\s*(?:impact|эффект)\.\s*$/gim, ".");
  cleaned = cleaned.replace(/эффект([^.:]*?)не рассчитано/gi, "эффект$1не рассчитан");
  cleaned = cleaned.replace(
    /контрагентами компания ([АБВ]) и компания ([АБВ])/gi,
    "контрагентами — компаниями $1 и $2",
  );
  cleaned = cleaned.replace(
    /\(?\s*relevance(?:\.score)?\s*=?\s*[0-9.,]*\s*\)?\.?\s*(—\s*)?/gi,
    "",
  );
  cleaned = cleaned.replace(/[ \t]{2,}/g, " ").replace(/[ \t]+([.,])/g, "$1").trim();
  return dropEmptiedLabelLines(text, cleaned)
    .split("\n")
    .map((line) => collapseProfileLine(line.trim()))
    .join("\n");
}

/**
 * Строка, которая была меткой и стала пустой, убирается.
 * Пустая строка между абзацами, которая и была пустой, остаётся.
 */
function dropEmptiedLabelLines(original: string, cleaned: string): string {
  const source = original.split("\n");
  const lines = cleaned.split("\n");
  if (source.length !== lines.length) return cleaned;
  return lines
    .filter((line, index) => line.trim() !== "" || source[index].trim() === "")
    .join("\n");
}

/** Подпись шага в чате. Сырой итог инструмента («news:news_001», «score=0.95») не показываем. */
export function humanStepNote(summary: string | undefined): string | undefined {
  const cleaned = cleanDisplayText(summary ?? "");
  if (!cleaned || !/[а-яё]/i.test(cleaned)) return undefined;
  return cleaned;
}

function dropHidden(text: string): string {
  return text
    .replace(new RegExp(`${HIDDEN}\\s*(?:[.!;:—-]+\\s*)?Поэтому\\s+`, "gi"), "")
    .replace(new RegExp(`${HIDDEN}+`, "g"), "");
}

/** Только слово «НЕ». \\b в JS не видит кириллицу, поэтому граница задана явно. */
function lowercaseNe(text: string): string {
  return text.replace(/(?<![A-Za-zА-Яа-яЁё0-9_])НЕ(?![A-Za-zА-Яа-яЁё0-9_])/g, "не");
}

/** 14.0 → 14,0. Адрес http(s) не меняем. */
function decimalComma(text: string): string {
  return text.replace(/https?:\/\/\S+|(\d)\.(\d)/g, (match, whole: string, frac: string) =>
    whole !== undefined ? `${whole},${frac}` : match,
  );
}

export function displaySourceTitle(source: Pick<Source, "id" | "title" | "type">): string {
  const profile = clientProfileTitle(source);
  if (profile) return profile;
  const cleaned = cleanDisplayText(source.title ?? "");
  if (!cleaned || cleaned.toLowerCase() === "источник") {
    return TYPE_TITLE[source.type] ?? source.type;
  }
  return cleaned;
}
