import { cleanDisplayText } from "@/utils/display-text";
import type { InsightDetail } from "@/types/insight";
import { InsightSection } from "./InsightSection";
import { SourcePills } from "./SourcePills";

type Insight = InsightDetail["insight"];

/** «Что произошло»: суть события, подтверждённые факты и источники плашками. */
export function WhatHappenedBlock({ insight }: { insight: Insight }) {
  const { event } = insight;
  const sources = insight.sources ?? [];
  return (
    <InsightSection title="Что произошло">
      <p className="text-sm">{cleanDisplayText(event.summary)}</p>
      {event.key_facts?.length ? (
        <ul className="mt-3 flex flex-col gap-1.5 text-sm">
          {event.key_facts.map((fact, i) => (
            <li key={i} className="flex gap-2">
              <span
                aria-hidden
                className="mt-2 size-1.5 shrink-0 rounded-full bg-opportunity"
              />
              {cleanDisplayText(fact)}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-4">
        {sources.length > 0 ? (
          <SourcePills sources={sources} />
        ) : event.source_url ? (
          <a
            href={event.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-medium text-bank hover:underline"
          >
            Первоисточник →
          </a>
        ) : null}
      </div>
    </InsightSection>
  );
}
