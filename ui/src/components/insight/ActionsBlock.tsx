import { cleanDisplayText } from "@/utils/display-text";
import type { Section, Source } from "@/types/insight";
import { ClaimBadge } from "./ClaimBadge";
import { InsightSection } from "./InsightSection";
import { SourceRefs } from "./SourceRefs";

interface ActionsBlockProps {
  actions: Section[];
  sources: Source[];
}

/** «Что можно сделать»: шаги из interpretation.actions. */
export function ActionsBlock({ actions, sources }: ActionsBlockProps) {
  return (
    <InsightSection title="Что можно сделать">
      {!actions || actions.length === 0 ? (
        <p className="text-sm text-muted-foreground">Нет данных.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {actions.map((action, i) => (
            <li
              key={i}
              className="flex gap-3 rounded-2xl border border-alfa-red/30 p-3.5 text-sm font-medium"
            >
              <span
                aria-hidden
                className="flex size-6 shrink-0 items-center justify-center rounded-full bg-alfa-red text-xs font-semibold text-primary-foreground"
              >
                {i + 1}
              </span>
              <span className="min-w-0">
                <ClaimBadge claimType={action.claim_type} />
                {cleanDisplayText(action.text)}
                <SourceRefs citations={action.citations} sources={sources} />
              </span>
            </li>
          ))}
        </ol>
      )}
    </InsightSection>
  );
}
