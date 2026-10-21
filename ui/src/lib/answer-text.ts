// Разбор текста ответа на куски: обычный текст и ссылки вида [1].
// Нужен, чтобы при постепенной печати ссылка появлялась целиком, а не как «[».

export type AnswerToken =
  | { type: "text"; value: string }
  | { type: "ref"; number: number; suffix: string };

export function tokenizeAnswer(text: string): AnswerToken[] {
  const tokens: AnswerToken[] = [];
  // Пробелы между ] и точкой/запятой съедаем: «раньше [2] .» → «раньше [2].»
  const pattern = /\[(\d+)\][ \t]*([.,]*)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) tokens.push({ type: "text", value: text.slice(last, index) });
    tokens.push({ type: "ref", number: Number(match[1]), suffix: match[2] ?? "" });
    last = index + match[0].length;
  }
  if (last < text.length) tokens.push({ type: "text", value: text.slice(last) });
  return tokens;
}

/** Длина в «единицах печати»: символ текста = 1, ссылка = 1. */
export function answerLength(tokens: AnswerToken[]): number {
  return tokens.reduce((sum, t) => sum + (t.type === "text" ? t.value.length : 1), 0);
}

/** Первые `units` единиц ответа. */
export function sliceAnswer(tokens: AnswerToken[], units: number): AnswerToken[] {
  const result: AnswerToken[] = [];
  let left = units;
  for (const token of tokens) {
    if (left <= 0) break;
    if (token.type === "ref") {
      result.push(token);
      left -= 1;
    } else {
      result.push({ type: "text", value: token.value.slice(0, left) });
      left -= token.value.length;
    }
  }
  return result;
}
