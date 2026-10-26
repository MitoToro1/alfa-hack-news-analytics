import { cleanDisplayText } from "@/utils/display-text";
import type { InsightDetail } from "@/types/insight";
import { InsightSection } from "./InsightSection";
import { SourcePills } from "./SourcePills";

type Insight = InsightDetail["insight"];

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** Ссылка на первоисточник, а если её нет — честная подпись, что новость демо. */
function OriginalSource({ event }: { event: Insight["event"] }) {
  const url = event.source_url?.trim();
  if (url && /^https?:\/\//i.test(url)) {
    const host = hostOf(url);
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-sm font-medium text-bank hover:underline"
      >
        Первоисточник{host ? `: ${host}` : ""} →
      </a>
    );
  }
  const name = event.source_name?.trim();
  // Демо-новости кейса имеют id news_NNN; новости с /check и из RSS — нет.
  const isDemo = /^news_\d+$/.test(event.event_id ?? "");
  return (
    <p className="text-xs text-muted-foreground">
      {isDemo
        ? `Источник: ${name ? `${name} · ` : ""}демо-новость кейса, ссылки на оригинал нет`
        : "Источник: ссылка на оригинал не указана"}
    </p>
  );
}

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
      <div className="mt-4 flex flex-col gap-2">
        {sources.length > 0 ? <SourcePills sources={sources} /> : null}
        <OriginalSource event={event} />
      </div>
    </InsightSection>
  );
}
