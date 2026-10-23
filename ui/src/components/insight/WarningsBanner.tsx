import type { Impact, InsightStatus } from "@/types/insight";

function humanSummary(warnings: string[], impact?: Impact): string | null {
  const blob = warnings.join("\n").toLowerCase();
  const parts: string[] = [];
  const noBank =
    /bank_perspective|bank_analytics|no_analytics/.test(blob) ||
    (/аналитик\w* банка/.test(blob) && /отсутств|не заполнен|нет/.test(blob));
  const amountReady = impact?.needs_data === false && typeof impact.amount_rub === "number";
  const noData =
    !amountReady &&
    (/needs_data/.test(blob) || /не хватает данных|недостаточно данных/.test(blob));
  if (noBank) parts.push("нет аналитики банка");
  if (noData) parts.push("не хватает данных для расчёта");
  if (parts.length === 0) return warnings.length > 0 ? "Разбор неполный" : null;
  return `Разбор неполный: ${parts.join(" / ")}`;
}

/** Жёлтая плашка: короткий смысл сверху, сырой текст бэка — под «Подробнее». */
export function WarningsBanner({
  warnings,
  status,
  impact,
}: {
  warnings: string[];
  status: InsightStatus;
  /** Если сумма уже посчитана, не пишем «не хватает данных для расчёта». */
  impact?: Impact;
}) {
  const summary = humanSummary(warnings, impact);
  const show = status === "error" || Boolean(summary);
  if (!show) return null;

  return (
    <div
      role="status"
      className="rounded-card border border-importance-medium/50 bg-importance-medium/10 p-4 text-sm"
    >
      {status === "error" ? <p>При подготовке разбора возникла ошибка.</p> : null}
      {summary ? <p>{summary}</p> : null}
      {warnings.length > 0 ? (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs text-muted-foreground">Подробнее</summary>
          <div className="mt-1 flex flex-col gap-1 text-xs text-muted-foreground">
            {warnings.map((warning, index) => (
              <p key={index}>{warning}</p>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}
