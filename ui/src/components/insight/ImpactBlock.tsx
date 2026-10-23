import { cleanDisplayText } from "@/utils/display-text";
import { cn } from "@/lib/utils";
import type { Impact } from "@/types/insight";
import {
  IMPACT_LABEL,
  IMPACT_TONE,
  NEEDS_DATA_FALLBACK,
  formatImpactAmount,
} from "./impact-format";
import { InsightSection } from "./InsightSection";
import { RequestDataButton } from "./RequestDataButton";

/** Блок «Влияние на компанию»: сумма и период либо «не хватает данных», формула под суммой. */
export function ImpactBlock({ impact }: { impact: Impact | undefined }) {
  if (!impact) return null;
  const tone = IMPACT_TONE[impact.type] ?? IMPACT_TONE.neutral;
  const hasAmount = !impact.needs_data && typeof impact.amount_rub === "number";

  return (
    <InsightSection title="Влияние на компанию">
      <p className={cn("mb-1 text-xs font-medium", tone)}>{IMPACT_LABEL[impact.type]}</p>
      {impact.needs_data ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            <strong className="font-semibold">Нужны данные:</strong>{" "}
            {cleanDisplayText(impact.data_required_hint || NEEDS_DATA_FALLBACK)}
          </p>
          <RequestDataButton />
        </div>
      ) : hasAmount ? (
        <p className={cn("text-3xl leading-tight font-bold", tone)}>
          {formatImpactAmount(impact.amount_rub as number)}
          {impact.period ? (
            <span className="text-base font-medium text-muted-foreground"> / {impact.period}</span>
          ) : null}
        </p>
      ) : null}
      {impact.formula ? (
        <div className="mt-3">
          <p className="text-xs font-medium text-muted-foreground">Как посчитано</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {cleanDisplayText(impact.formula)}
          </p>
        </div>
      ) : null}
    </InsightSection>
  );
}
