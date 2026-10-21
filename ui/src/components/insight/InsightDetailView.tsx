import type { InsightDetail } from "@/types/insight";
import { AiSummaryBlock } from "./AiSummaryBlock";
import { BankPerspectiveBlock } from "./BankPerspectiveBlock";
import { InsightSection } from "./InsightSection";
import { SectionList } from "./SectionList";
import { SourcesList } from "./SourcesList";

export function InsightDetailView({ detail }: { detail: InsightDetail }) {
  const { insight } = detail;
  const { event, relevance, interpretation, client_context: client } = insight;
  const sources = insight.sources ?? [];
  const warnings = detail.warnings ?? [];

  return (
    <div className="flex flex-col gap-4 px-6 pb-6">
      {detail.status !== "ok" || warnings.length > 0 ? (
        <div
          role="status"
          className="rounded-lg border border-importance-medium/50 bg-importance-medium/10 p-3 text-sm"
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

      <InsightSection title="Что произошло">
        <p className="text-sm">{event.summary}</p>
        <a
          href={event.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-block text-xs text-alfa-red hover:underline"
        >
          Первоисточник →
        </a>
      </InsightSection>

      <InsightSection title="Факты" tone="fact" tag="Подтверждено">
        {event.key_facts?.length ? (
          <ul className="flex flex-col gap-2 text-sm">
            {event.key_facts.map((fact, i) => (
              <li key={i} className="flex gap-2">
                <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-current opacity-40" />
                {fact}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Нет данных.</p>
        )}
      </InsightSection>

      <InsightSection title="Почему важно для этой компании">
        <p className="mb-3 text-sm">{relevance.reasoning}</p>
        {interpretation.why_it_matters ? (
          <SectionList items={[interpretation.why_it_matters]} sources={sources} />
        ) : null}
      </InsightSection>

      <BankPerspectiveBlock bankPerspective={insight.bank_perspective} />

      <AiSummaryBlock aiSummary={insight.ai_summary} />

      <div className="grid gap-4 md:grid-cols-2">
        <InsightSection title="Риски">
          <SectionList items={interpretation.risks} sources={sources} />
        </InsightSection>
        <InsightSection title="Возможности">
          <SectionList items={interpretation.opportunities} sources={sources} />
        </InsightSection>
      </div>

      <InsightSection title="Что можно сделать">
        <SectionList items={interpretation.actions} sources={sources} />
      </InsightSection>

      <InsightSection title="На чём основан вывод">
        <p className="text-sm">
          {client.company_name} · {client.industry}
        </p>
        {client.products?.length ? (
          <ul className="mt-2 flex flex-wrap gap-2">
            {client.products.map((product) => (
              <li key={product} className="rounded-full border bg-muted px-3 py-1 text-xs">
                {product}
              </li>
            ))}
          </ul>
        ) : null}
      </InsightSection>

      <InsightSection title="Источники">
        <SourcesList sources={sources} />
      </InsightSection>
    </div>
  );
}
