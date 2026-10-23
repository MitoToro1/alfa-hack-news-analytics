import { mockClients } from "@/mocks/registry";

/**
 * Буква — номер в id: SYN_1 → А, SYN_2 → Б, SYN_3 → В.
 * Короткая отрасль в шапке задана командой. Полный текст отрасли — только в профиле.
 */
const LETTERS = "АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ";

export function clientLetter(clientId: string): string | null {
  const match = /^SYN_(\d+)$/.exec(clientId.trim());
  if (!match) return null;
  const index = Number(match[1]) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= LETTERS.length) return null;
  return LETTERS[index] ?? null;
}

/**
 * Короткая отрасль в подписи шапки. Решение команды, не текст из профиля.
 * Полное название отрасли остаётся только в блоке профиля клиента.
 */
const SHORT_SECTOR: Record<string, string> = {
  SYN_1: "оптовая торговля",
  SYN_2: "IT-дистрибуция",
  SYN_3: "строительство",
};

/** «Компания А (оптовая торговля)». Переключатель, селект /check и заголовок инсайта. */
export function clientPublicLabel(clientId: string): string {
  const letter = clientLetter(clientId);
  if (!letter) return clientId;
  const sector = SHORT_SECTOR[clientId.trim()];
  if (!sector) return `Компания ${letter}`;
  return `Компания ${letter} (${sector})`;
}

/** «Компания А» — заголовки, где не нужно склонение. */
export function clientHeadingName(clientId: string): string | null {
  const letter = clientLetter(clientId);
  return letter ? `Компания ${letter}` : null;
}

/** «компания А» — внутри предложения, без отрасли. */
export function clientInlineName(clientId: string): string | null {
  const letter = clientLetter(clientId);
  return letter ? `компания ${letter}` : null;
}

/** Перед именем → «компании А» (родительный, дательный и предложный на письме совпадают). */
const GENITIVE_BEFORE = new Set([
  "для",
  "у",
  "от",
  "из",
  "без",
  "до",
  "после",
  "около",
  "деятельности",
  "прибыли",
  "налога",
  "портфеля",
  "прибыль",
  "выручка",
  "расходы",
  "счета",
  "портфель",
  "депозит",
  "кредит",
  "контрагент",
  "маржа",
  "маржи",
  "на",
  "о",
  "об",
  "при",
  "по",
  "к",
]);

const INSTRUMENTAL_BEFORE = new Set([
  "с",
  "со",
  "между",
  "контрагентом",
  "клиентом",
  "партнёром",
  "партнером",
]);

/** Краткое причастие среднего рода сразу после имени → женский род. */
const NEUTER_PREDICATE: Record<string, string> = {
  вынуждено: "вынуждена",
  рассчитано: "рассчитана",
  связано: "связана",
  определено: "определена",
  направлено: "направлена",
  основано: "основана",
  показано: "показана",
  включено: "включена",
  задано: "задана",
  принято: "принята",
  сохранено: "сохранена",
  применено: "применена",
  построено: "построена",
  оценено: "оценена",
  зафиксировано: "зафиксирована",
  обусловлено: "обусловлена",
  ограничено: "ограничена",
  привязано: "привязана",
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function companyForm(letter: string, prevWord: string, sentenceStart: boolean): string {
  const word = prevWord.toLowerCase();
  const plain = word.replaceAll("ё", "е");
  let prefix = "";
  let stem = "компания";
  if (plain === "контрагентом") {
    prefix = "— ";
    stem = "компанией";
  } else if (/^контрагент(?:а|у|е)?$/.test(plain)) {
    stem = "компании";
  } else if (plain === "релевантна" || plain === "релевантен" || plain === "релевантно") {
    prefix = "для ";
    stem = "компании";
  } else if (INSTRUMENTAL_BEFORE.has(word) || INSTRUMENTAL_BEFORE.has(plain)) {
    stem = "компанией";
  } else if (GENITIVE_BEFORE.has(word) || GENITIVE_BEFORE.has(plain)) {
    stem = "компании";
  }
  if (sentenceStart && !prefix) stem = stem.charAt(0).toUpperCase() + stem.slice(1);
  return `${prefix}${stem} ${letter}`;
}

function isSentenceStart(before: string): boolean {
  return /^[\s]*$/.test(before) || /[.!?…]\s*$/.test(before) || /\n\s*$/.test(before);
}

/** Юридическое имя и отдельный SYN_n в тексте → «компания А». id внутри ins_SYN_1_… не трогаем. */
export function maskClientMentions(text: string): string {
  const aliases: { from: string; letter: string; id: boolean }[] = [];
  for (const client of mockClients()) {
    const letter = clientLetter(client.client_id);
    if (!letter) continue;
    const name = client.company_name?.trim();
    if (name && name !== client.client_id) aliases.push({ from: name, letter, id: false });
    aliases.push({ from: client.client_id, letter, id: true });
  }
  aliases.sort((a, b) => b.from.length - a.from.length);
  let result = text;
  for (const alias of aliases) {
    const body = escapeRegExp(alias.from);
    const pattern = alias.id ? `(?<![A-Za-z0-9_])${body}(?![A-Za-z0-9_])` : body;
    result = result.replace(new RegExp(pattern, "g"), (_match, offset: number, whole: string) => {
      const before = whole.slice(0, offset);
      const prevWord = before.match(/([A-Za-zА-Яа-яЁё-]+)\s*$/)?.[1] ?? "";
      return companyForm(alias.letter, prevWord, isSentenceStart(before));
    });
  }
  return agreeCompanyGender(result);
}

/** «компания Б (ВЭД, Китай) вынуждено» → «вынуждена». Незнакомое слово не трогаем. */
export function agreeCompanyGender(text: string): string {
  return text.replace(
    /(компани(?:ей|[яюеи])\s+[А-ЯЁ])(\s*\([^)]{0,80}\)\s+|\s+)([а-яё]+)/gi,
    (full, name: string, gap: string, word: string) => {
      const feminine = NEUTER_PREDICATE[word.toLowerCase()];
      if (!feminine) return full;
      const shaped =
        word[0] === word[0].toUpperCase()
          ? feminine.charAt(0).toUpperCase() + feminine.slice(1)
          : feminine;
      return `${name}${gap}${shaped}`;
    },
  );
}
