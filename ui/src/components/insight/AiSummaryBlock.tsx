import { cleanDisplayText } from "@/utils/display-text";
import type { InsightDetail } from "@/types/insight";
import { InsightSection } from "./InsightSection";

type AiSummary = InsightDetail["insight"]["ai_summary"];

/** Вывод модели: всегда с явной пометкой AI, отдельно от фактов и позиции банка. */
export function AiSummaryBlock({ aiSummary }: { aiSummary: AiSummary | undefined }) {
  if (!aiSummary) return null;
  return (
    <InsightSection title="Вывод AI" tone="ai" tag="AI">
      <p className="text-sm">{cleanDisplayText(aiSummary.text)}</p>
      <div className="mt-3 space-y-1 border-t border-ai/20 pt-2 text-xs text-muted-foreground">
        {aiSummary.model ? <p>Модель: {aiSummary.model}</p> : null}
        {aiSummary.disclaimer ? <p>{aiSummary.disclaimer}</p> : null}
      </div>
    </InsightSection>
  );
}
