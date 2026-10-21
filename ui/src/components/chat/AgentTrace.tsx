import type { TraceStep } from "@/types/insight";
import { AgentStepRow } from "./AgentStepRow";

interface AgentTraceProps {
  /** Шаги для показа (см. getDisplaySteps). */
  steps: TraceStep[];
  /** Сколько шагов завершено; следующий по очереди выполняется. */
  doneCount: number;
}

/** Шаги появляются по очереди: завершённые с галочкой, текущий крутится. */
export function AgentTrace({ steps, doneCount }: AgentTraceProps) {
  if (steps.length === 0) return null;
  const visible = steps.slice(0, doneCount + 1);
  return (
    <div className="rounded-lg border bg-secondary/40 p-3">
      <h3 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
        Шаги агента
      </h3>
      <ol className="flex flex-col gap-2" aria-label="Шаги агента" aria-live="polite">
        {visible.map((step, i) => (
          <AgentStepRow key={`${step.state}-${i}`} step={step} running={i === doneCount} />
        ))}
      </ol>
    </div>
  );
}
