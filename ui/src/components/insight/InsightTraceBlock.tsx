import type { InsightTrace } from "@/types/insight";

function formatSeconds(ms: number): string {
  const seconds = (Number(ms) || 0) / 1000;
  const digits = seconds >= 1 ? 1 : 3;
  return `${seconds.toLocaleString("ru-RU", { maximumFractionDigits: digits, minimumFractionDigits: seconds >= 1 ? 1 : 0 })} с`;
}

function formatRub(value: number): string {
  return `${(Number(value) || 0).toLocaleString("ru-RU", { maximumFractionDigits: 4 })} ₽`;
}

/** Сворачиваемый след прогона. Пустой llm_usage не показываем. */
export function InsightTraceBlock({ trace }: { trace: InsightTrace | null }) {
  if (!trace) return null;
  const steps = [...(trace.steps ?? [])].sort((a, b) => a.index - b.index);

  return (
    <details className="rounded-card bg-card p-5">
      <summary className="cursor-pointer text-base font-semibold">
        Как агент пришёл к выводу
      </summary>
      <p className="mt-3 text-sm text-muted-foreground">
        {formatSeconds(trace.total_duration_ms)} · {formatRub(trace.total_cost_rub)}
      </p>
      <ol className="mt-3 flex flex-col gap-2">
        {steps.map((step) => (
          <li key={step.index} className="rounded-2xl bg-page px-3 py-2 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-medium">
                {step.index}. {step.label_ru}
              </span>
              <span className="text-xs text-muted-foreground">
                {formatSeconds(step.duration_ms)}
              </span>
            </div>
            {step.tools_called?.length ? (
              <p className="mt-1 text-xs text-muted-foreground">
                {step.tools_called.join(", ")}
              </p>
            ) : null}
            {step.llm_usage?.model ? (
              <p className="mt-1 text-xs text-muted-foreground">{step.llm_usage.model}</p>
            ) : null}
          </li>
        ))}
      </ol>
    </details>
  );
}
