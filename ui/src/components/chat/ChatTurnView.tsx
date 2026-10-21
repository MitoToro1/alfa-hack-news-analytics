import { getDisplaySteps } from "@/lib/agent-trace";
import { getTurnPhase, type ChatTurn } from "@/lib/use-agent-chat";
import type { Source } from "@/types/insight";
import { AgentTrace } from "./AgentTrace";
import { AnswerText } from "./AnswerText";

interface ChatTurnViewProps {
  turn: ChatTurn;
  sources: Source[];
}

function AgentNote({ children }: { children: string }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

/** Один вопрос: пузырь пользователя → шаги агента → ответ. */
export function ChatTurnView({ turn, sources }: ChatTurnViewProps) {
  const phase = getTurnPhase(turn);
  const steps = getDisplaySteps(turn.trace);
  const showAnswer = turn.answer && (phase === "typing" || phase === "finished");

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-lg bg-alfa-red px-3 py-2 text-sm text-primary-foreground">
          {turn.question}
        </div>
      </div>

      {phase === "loading" ? <AgentNote>Агент приступает к работе…</AgentNote> : null}
      {phase === "error" ? (
        <AgentNote>Не удалось получить ответ агента. Попробуйте ещё раз.</AgentNote>
      ) : null}

      <AgentTrace steps={steps} doneCount={turn.doneCount} />

      {phase === "failed" ? (
        <AgentNote>Ответ не подготовлен: анализ прервался.</AgentNote>
      ) : null}

      {showAnswer && turn.answer ? (
        <div className="animate-in rounded-lg bg-ai-soft px-3 py-2 text-sm duration-300 fade-in motion-reduce:animate-none">
          <div className="mb-1 text-xs font-medium text-ai">Агент · AI</div>
          <AnswerText
            text={turn.answer.text}
            typedUnits={turn.typedUnits}
            sources={sources}
          />
        </div>
      ) : null}
    </div>
  );
}
