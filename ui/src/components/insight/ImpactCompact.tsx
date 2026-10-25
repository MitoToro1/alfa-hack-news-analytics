import { cleanDisplayText } from "@/utils/display-text";
import { cn } from "@/lib/utils";
import type { Impact } from "@/types/insight";
import { IMPACT_TONE, NEEDS_DATA_FALLBACK, formatImpactAmount } from "./impact-format";
import { RequestDataButton } from "./RequestDataButton";

/** Короткая версия impact для карточки ленты. Нет impact — ничего не показываем. */
export function ImpactCompact({ impact }: { impact: Impact | undefined }) {
  if (!impact) return null;
  const tone = IMPACT_TONE[impact.type] ?? IMPACT_TONE.neutral;

  if (impact.needs_data) {
    return (
      <div className="relative z-10 flex flex-col gap-2 rounded-lg bg-page px-3 py-2">
        <p className="line-clamp-3 text-xs text-muted-foreground">
          <strong className="font-semibold text-foreground">Нужны данные:</strong>{" "}
          {cleanDisplayText(impact.data_required_hint || NEEDS_DATA_FALLBACK)}
        </p>
        <RequestDataButton className="h-8 px-3 text-xs" />
      </div>
    );
  }
  if (typeof impact.amount_rub !== "number") return null;
  return (
    <p className={cn("text-2xl leading-tight font-bold", tone)}>
      {formatImpactAmount(impact.amount_rub)}
      {impact.period ? (
        <span className="text-xs font-medium text-muted-foreground"> / {impact.period}</span>
      ) : null}
    </p>
  );
}
