import { FeedbackButtons } from "@/components/feedback/FeedbackButtons";
import { getInsightTrace } from "@/lib/api";
import type { InsightDetail } from "@/types/insight";
import { ActionsBlock } from "./ActionsBlock";
import { AiSummaryBlock } from "./AiSummaryBlock";
import { BankPerspectiveBlock } from "./BankPerspectiveBlock";
import { ClientBasisBlock } from "./ClientBasisBlock";
import { InsightHeader } from "./InsightHeader";
import { InsightSection } from "./InsightSection";
import { InsightSources } from "./InsightSources";
import { InsightTraceBlock } from "./InsightTraceBlock";
import { MatchedFeatures } from "./MatchedFeatures";
import { SectionList } from "./SectionList";
import { WhatHappenedBlock } from "./WhatHappenedBlock";

export function InsightDetailView({ detail }: { detail: InsightDetail }) {
  const { insight } = detail;
  const { event, relevance, interpretation, client_context: client } = insight;
  const sources = insight.sources ?? [];
  const warnings = detail.warnings ?? [];

  return (
    <div className="grid items-start gap-3 @3xl:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="flex min-w-0 flex-col gap-3">
        <InsightHeader title={event.title} companyName={client.company_name} />

        {detail.status !== "ok" || warnings.length > 0 ? (
          <div
            role="status"
            className="rounded-card border border-importance-medium/50 bg-importance-medium/10 p-4 text-sm"
          >
            {detail.status === "partial"
              ? "Разбор получен не полностью."
              : detail.status === "error"
                ? "При подготовке разбора возникла ошибка."
                : null}
            {warnings.map((w, i) => (
              <p key={i}>{w}</p>
            ))}
          </div>
        ) : null}

        <WhatHappenedBlock insight={insight} />

        <InsightSection title="Почему это важно вам">
          <p className="mb-2 text-xs text-muted-foreground">
            Релевантность: {Math.round((Number(relevance.score) || 0) * 100)}%
          </p>
          <p className="mb-3 text-sm">{relevance.reasoning}</p>
          <MatchedFeatures codes={relevance.matched_features} />
          {interpretation.why_it_matters ? (
            <SectionList items={[interpretation.why_it_matters]} sources={sources} />
          ) : null}
        </InsightSection>

        <BankPerspectiveBlock bankPerspective={insight.bank_perspective} />

        <AiSummaryBlock aiSummary={insight.ai_summary} />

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
        <ClientBasisBlock client={client} />
        <ActionsBlock actions={interpretation.actions} sources={sources} />
        <FeedbackButtons
          surface="page"
          className="px-1"
          insightId={insight.insight_id}
          clientId={client.client_id}
        />
        <p className="px-1 text-xs text-muted-foreground">
          Не является индивидуальной инвестиционной рекомендацией
        </p>
      </div>

      <div className="@3xl:col-span-2 flex min-w-0 flex-col gap-3">
        <InsightSources sources={sources} />
        <InsightTraceBlock trace={getInsightTrace()} />
      </div>
    </div>
  );
}
