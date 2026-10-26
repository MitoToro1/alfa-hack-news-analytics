import { FeedbackButtons } from "@/components/feedback/FeedbackButtons";
import { getInsightTrace, isInsightTracePending } from "@/lib/api";
import type { InsightDetail } from "@/types/insight";
import { ActionsBlock } from "./ActionsBlock";
import { AiSummaryBlock } from "./AiSummaryBlock";
import { BankPerspectiveBlock } from "./BankPerspectiveBlock";
import { ClaimLegend } from "./ClaimLegend";
import { ClientBasisBlock } from "./ClientBasisBlock";
import { ImpactBlock } from "./ImpactBlock";
import { ImpactChain } from "./ImpactChain";
import { InsightHeader } from "./InsightHeader";
import { CopyInsightButton } from "./CopyInsightButton";
import { InsightSection } from "./InsightSection";
import { InsightSources } from "./InsightSources";
import { clientPublicLabel } from "@/utils/client-label";
import { cleanDisplayText } from "@/utils/display-text";
import { InsightTraceBlock } from "./InsightTraceBlock";
import type { TracePlayStep } from "@/components/trace/TracePlayback";
import { WarningsBanner } from "./WarningsBanner";
import { MatchedFeatures } from "./MatchedFeatures";
import { SectionList } from "./SectionList";
import { WhatHappenedBlock } from "./WhatHappenedBlock";

interface InsightDetailViewProps {
  detail: InsightDetail;
  /** Ключ новости из адреса: по нему лента и инсайт хранят одну и ту же оценку. */
  feedbackId?: string;
  /** Шаги из POST /api/insights/arbitrary. Без этого поля след берётся из мока. */
  agentSteps?: TracePlayStep[];
}

export function InsightDetailView({ detail, feedbackId, agentSteps }: InsightDetailViewProps) {
  const { insight } = detail;
  const { event, relevance, interpretation, client_context: client } = insight;
  const sources = insight.sources ?? [];
  const warnings = detail.warnings ?? [];
  const hasBankItems = [
    interpretation.why_it_matters,
    ...interpretation.risks,
    ...interpretation.opportunities,
    ...interpretation.actions,
  ].some((item) => item?.claim_type === "bank_analytics");

  return (
    <div className="grid items-start gap-3 @3xl:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="flex min-w-0 flex-col gap-3">
        <WarningsBanner warnings={warnings} status={detail.status} impact={insight.impact} />

        <InsightHeader
          title={event.title}
          companyName={clientPublicLabel(client.client_id)}
        />
        <ClaimLegend />

        <WhatHappenedBlock insight={insight} />

        <InsightSection title="Почему это важно вам">
          <p className="mb-2 text-xs text-muted-foreground">
            Релевантность: {Math.round((Number(relevance.score) || 0) * 100)}%
          </p>
          <p className="mb-3 text-sm">{cleanDisplayText(relevance.reasoning)}</p>
          <MatchedFeatures codes={relevance.matched_features} />
          {interpretation.why_it_matters ? (
            <SectionList items={[interpretation.why_it_matters]} sources={sources} />
          ) : null}
        </InsightSection>

        <BankPerspectiveBlock
          bankPerspective={insight.bank_perspective}
          hasBankItems={hasBankItems}
        />

        <AiSummaryBlock aiSummary={insight.ai_summary} />

        <ImpactChain steps={insight.impact_chain} />

        <div className="grid gap-3 @xl:grid-cols-2">
          <InsightSection title="Риски">
            <SectionList items={interpretation.risks} sources={sources} />
          </InsightSection>
          <InsightSection title="Возможности">
            <SectionList items={interpretation.opportunities} sources={sources} />
          </InsightSection>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <ImpactBlock impact={insight.impact} />
        <ClientBasisBlock client={client} />
        <ActionsBlock actions={interpretation.actions} sources={sources} />
        <div className="px-1">
          <CopyInsightButton detail={detail} />
        </div>
        <FeedbackButtons
          surface="page"
          className="px-1"
          insightId={feedbackId ?? insight.insight_id}
          clientId={client.client_id}
        />
        <p className="px-1 text-xs text-muted-foreground">
          Не является индивидуальной инвестиционной рекомендацией
        </p>
      </div>

      <div className="@3xl:col-span-2 flex min-w-0 flex-col gap-3">
        <InsightSources sources={sources} />
        <InsightTraceBlock
          trace={agentSteps ? null : getInsightTrace(event.event_id)}
          pending={agentSteps ? false : isInsightTracePending(event.event_id)}
          playSteps={agentSteps}
          startOpen={Boolean(agentSteps)}
        />
      </div>
    </div>
  );
}
