import { answerLength, sliceAnswer, tokenizeAnswer } from "@/lib/answer-text";
import { cleanDisplayText } from "@/utils/display-text";
import type { Source } from "@/types/insight";
import { AnswerCitation } from "./AnswerCitation";

interface AnswerTextProps {
  text: string;
  /** Сколько единиц ответа показать (для печати по мере прихода). */
  typedUnits: number;
  sources: Source[];
}

export function AnswerText({ text, typedUnits, sources }: AnswerTextProps) {
  const tokens = tokenizeAnswer(cleanDisplayText(text));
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
