import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/states/ErrorState";
import { getDisplaySteps, getStepLabel } from "@/lib/agent-trace";
import { AGENT_TRACE_PENDING } from "@/demo/demo-reply";
import { getTurnPhase, type ChatTurn } from "@/lib/use-agent-chat";
import type { Source } from "@/types/insight";
import { TracePlayback, type TracePlayStep } from "@/components/trace/TracePlayback";
import { humanStepNote } from "@/utils/display-text";
import { AnswerText } from "./AnswerText";

interface ChatTurnViewProps {
  turn: ChatTurn;
  sources: Source[];
  onRetry?: () => void;
}

function AgentNote({ children }: { children: string }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

function TurnSkeleton() {
  return (
    <div className="flex flex-col gap-2" aria-busy="true" aria-label="Агент готовит ответ">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-4/5" />
    </div>
  );
}

/** Один вопрос: пузырь пользователя → шаги агента → ответ. */
export function ChatTurnView({ turn, sources, onRetry }: ChatTurnViewProps) {
  const phase = getTurnPhase(turn);
  const steps = getDisplaySteps(turn.trace);
  const playSteps: TracePlayStep[] = steps.map((step, index) => ({
    index,
    label: step.label_ru || getStepLabel(step),
    summary: humanStepNote(step.summary),
    durationMs: step.duration_ms,
    resultStatus: step.result_status,
    tools: step.tools_called,
    model: typeof step.llm_usage?.model === "string" ? step.llm_usage.model : undefined,
  }));
  const showAnswer = turn.answer && (phase === "typing" || phase === "finished");

  return (
    <div className="flex min-w-0 flex-col gap-3 break-words">
      <div className="flex min-w-0 justify-end">
        <div className="max-w-[85%] min-w-0 break-words rounded-lg bg-alfa-red px-3 py-2 text-sm text-primary-foreground">
          {turn.question}
        </div>
      </div>

      {phase === "loading" ? <TurnSkeleton /> : null}
      {phase === "error" && onRetry ? (
        <ErrorState message="Агент сейчас недоступен. Попробуйте позже." onRetry={onRetry} />
      ) : null}

      {playSteps.length > 0 ? (
        <TracePlayback
          steps={playSteps}
          runKey={`chat-${turn.id}`}
          title="Шаги агента"
          variant="compact"
          totalDurationMs={turn.traceTotals?.totalDurationMs}
          totalCostRub={turn.traceTotals?.totalCostRub}
        />
      ) : null}
      {turn.demo && steps.length === 0 && phase !== "loading" && phase !== "error" ? (
        <AgentNote>{AGENT_TRACE_PENDING}</AgentNote>
      ) : null}

      {phase === "failed" ? (
        <AgentNote>Ответ не подготовлен: анализ прервался.</AgentNote>
      ) : null}

      {showAnswer && turn.answer ? (
        <div className="min-w-0 animate-in break-words rounded-lg bg-ai-soft px-3 py-2 text-sm duration-300 fade-in motion-reduce:animate-none">
          <div className="mb-1 text-xs font-medium text-ai">
            Агент · AI{turn.demo ? " · демо" : ""}
          </div>
          {turn.demo ? (
            <p className="mb-1 text-xs text-muted-foreground">
              Агент сейчас недоступен. Ниже демо-ответ, он не относится к вашему вопросу.
            </p>
          ) : null}
          <div className="whitespace-pre-line">
            <AnswerText
              text={turn.answer.text}
              typedUnits={turn.typedUnits}
              sources={sources}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
