import { cn } from "@/lib/utils";
import type { AgentStep, AgentStepStatus } from "@/lib/types";

const STATUS_MARK: Record<AgentStepStatus, string> = {
  done: "✓",
  running: "…",
  pending: "○",
};

export function AgentSteps({ steps }: { steps: AgentStep[] }) {
  if (steps.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1 text-xs" aria-label="Шаги агента">
      {steps.map((step) => (
        <li
          key={step.id}
          className={cn(
            "flex items-center gap-2",
            step.status === "pending" && "text-muted-foreground",
            step.status === "running" && "font-medium text-alfa-red",
          )}
        >
          <span aria-hidden className="w-4 text-center">
            {STATUS_MARK[step.status]}
          </span>
          {step.label}
        </li>
      ))}
    </ul>
  );
}
