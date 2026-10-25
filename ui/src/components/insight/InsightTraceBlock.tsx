"use client";

import { useState } from "react";
import { AGENT_TRACE_PENDING } from "@/demo/demo-reply";
import type { InsightTrace } from "@/types/insight";
import { TracePlayback, type TracePlayStep } from "@/components/trace/TracePlayback";

function toPlaySteps(trace: InsightTrace): TracePlayStep[] {
  return [...(trace.steps ?? [])]
    .sort((a, b) => a.index - b.index)
    .map((step) => ({
      index: step.index,
      label: step.label_ru,
      durationMs: step.duration_ms,
      resultStatus: step.result_status,
      tools: step.tools_called,
      model: step.llm_usage?.model,
    }));
}

/** Сворачиваемый след прогона. Нет трейса для этой новости — короткая заглушка. */
export function InsightTraceBlock({
  trace,
  pending = false,
  playSteps,
  startOpen = false,
}: {
  trace: InsightTrace | null;
  pending?: boolean;
  /** Шаги из ответа проверки новости. Если переданы — мок-след не используем. */
  playSteps?: TracePlayStep[];
  startOpen?: boolean;
}) {
  const [opened, setOpened] = useState(startOpen);

  if (playSteps && playSteps.length === 0) {
    return (
      <section className="rounded-card bg-card p-5">
        <h2 className="text-base font-semibold">Как агент пришёл к выводу</h2>
        <p className="mt-3 text-sm text-muted-foreground">Сервер не прислал шаги агента.</p>
      </section>
    );
  }

  if (!trace && !playSteps && pending) {
    return (
      <section className="rounded-card bg-card p-5">
        <h2 className="text-base font-semibold">Как агент пришёл к выводу</h2>
        <p className="mt-3 text-sm text-muted-foreground">{AGENT_TRACE_PENDING}</p>
      </section>
    );
  }
  if (!trace && !playSteps) return null;

  const steps = playSteps ?? toPlaySteps(trace as InsightTrace);
  const runKey = steps.map((step) => `${step.index}:${step.label}`).join("-");

  return (
      <details
      className="rounded-card bg-card p-5"
      open={startOpen || undefined}
      onToggle={(event) => {
        if (event.currentTarget.open) setOpened(true);
      }}
    >
      <summary className="cursor-pointer text-base font-semibold">
        Как агент пришёл к выводу
      </summary>
      {opened ? (
        <TracePlayback
          steps={steps}
          runKey={runKey}
          totalDurationMs={trace?.total_duration_ms}
          totalCostRub={trace?.total_cost_rub}
        />
      ) : null}
    </details>
  );
}
