import { answerLength, sliceAnswer, tokenizeAnswer, type AnswerToken } from "@/lib/answer-text";
import { cleanDisplayText } from "@/utils/display-text";
import type { Source } from "@/types/insight";
import { AnswerCitation } from "./AnswerCitation";

function sortConsecutiveRefs(tokens: AnswerToken[]): AnswerToken[] {
  const sorted: AnswerToken[] = [];
  let run: Extract<AnswerToken, { type: "ref" }>[] = [];
  const flush = () => {
    if (run.length === 0) return;
    const tail = [...run].reverse().find((item) => item.suffix)?.suffix ?? "";
    const refs = run.map((item) => ({ ...item, suffix: "" }));
    refs.sort((a, b) => a.number - b.number);
    refs[refs.length - 1].suffix = tail;
    sorted.push(...refs);
    run = [];
  };
  for (const token of tokens) {
    if (token.type === "ref") {
      run.push(token);
      continue;
    }
    if (token.type === "text" && run.length > 0 && /^\s*$/.test(token.value)) continue;
    flush();
    sorted.push(token);
  }
  flush();
  return sorted;
}

interface AnswerTextProps {
  text: string;
  /** Сколько единиц ответа показать (для печати по мере прихода). */
  typedUnits: number;
  sources: Source[];
}

export function AnswerText({ text, typedUnits, sources }: AnswerTextProps) {
  const tokens = sortConsecutiveRefs(tokenizeAnswer(cleanDisplayText(text)));
  const typing = typedUnits < answerLength(tokens);
  const visible = sliceAnswer(tokens, typedUnits);
  return (
    <>
      {visible.map((token, i) =>
        token.type === "text" ? (
          <span key={i}>{token.value}</span>
        ) : (
          <AnswerCitation
            key={i}
            number={token.number}
            suffix={token.suffix}
            sources={sources}
          />
        ),
      )}
      {typing ? (
        <span aria-hidden className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 animate-pulse bg-ai" />
      ) : null}
    </>
  );
}
