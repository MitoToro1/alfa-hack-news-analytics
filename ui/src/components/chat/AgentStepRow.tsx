import { formatDuration, getStepLabel, isFailedStep } from "@/lib/agent-trace";
import { cn } from "@/lib/utils";
import type { TraceStep } from "@/types/insight";

interface AgentStepRowProps {
  step: TraceStep;
  /** true — шаг ещё выполняется (крутится индикатор). */
  running: boolean;
}

function StepIcon({ running, failed }: { running: boolean; failed: boolean }) {
  if (running) {
    return (
      <span
        aria-hidden
        className="block size-4 animate-spin rounded-full border-2 border-alfa-red border-t-transparent motion-reduce:animate-pulse"
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-4 animate-in items-center justify-center rounded-full text-[10px] font-bold leading-none text-white zoom-in-50 duration-300 motion-reduce:animate-none",
        failed ? "bg-destructive" : "bg-fact",
      )}
    >
      {failed ? "✕" : "✓"}
    </span>
  );
}

export function AgentStepRow({ step, running }: AgentStepRowProps) {
  const failed = !running && isFailedStep(step);
  return (
    <li className="flex animate-in gap-2 text-sm duration-300 fade-in slide-in-from-bottom-1 motion-reduce:animate-none">
      <span className="mt-0.5 shrink-0">
        <StepIcon running={running} failed={failed} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span
            className={cn(
              "font-medium",
              running && "text-alfa-red",
              failed && "text-destructive",
            )}
          >
            {step.label_ru || getStepLabel(step)}
            {running ? "…" : ""}
          </span>
          {!running ? (
            <span className="shrink-0 text-xs text-muted-foreground">
              {formatDuration(step.duration_ms)}
            </span>
          ) : null}
        </div>
        {!running && step.summary ? (
          <p
            className={cn(
              "animate-in text-xs duration-300 fade-in motion-reduce:animate-none",
              failed ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {step.summary}
          </p>
        ) : null}
      </div>
    </li>
  );
}
