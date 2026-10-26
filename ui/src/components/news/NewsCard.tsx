import { FeedbackButtons } from "@/components/feedback/FeedbackButtons";
import { ImpactCompact } from "@/components/insight/ImpactCompact";
import { MatchedBadge } from "@/components/insight/MatchedBadge";
import { cleanDisplayText } from "@/utils/display-text";
import { getKinds } from "@/lib/insight-kind";
import { isLowRelevance } from "@/lib/importance";
import { Badge } from "@/components/ui/badge";
import type { InsightCard } from "@/types/insight";
import { KindLabel } from "./KindLabel";

interface NewsCardProps {
  item: InsightCard;
  /** Выбранный клиент; без него оценка хранится под ключом default. */
  clientId?: string;
  onSelect: (insightId: string) => void;
}

const SOURCE_LABELS: Record<InsightCard["source_type"], string> = {
  external_news: "Новость",
  alfa_analytics: "Аналитика Альфа-Банка",
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
}

export function NewsCard({ item, clientId, onSelect }: NewsCardProps) {
  const kinds = getKinds(item);
  const low = isLowRelevance(item.relevance_score);
  const source = [SOURCE_LABELS[item.source_type] ?? item.source_type, formatDate(item.published_at)]
    .filter(Boolean)
    .join(" · ");

  return (
    <article
      data-low-relevance={low || undefined}
      className={`relative flex h-full flex-col gap-3 rounded-card bg-card p-5 transition-shadow focus-within:ring-2 focus-within:ring-alfa-red/40 hover:shadow-md${low ? " opacity-60 hover:opacity-100" : ""}`}
    >
      {kinds.length > 0 || low ? (
        <div className="flex flex-wrap gap-2">
          {low ? (
            <Badge variant="outline" className="text-muted-foreground">
              Низкая релевантность
            </Badge>
          ) : null}
          {kinds.map((kind) => (
            <KindLabel key={kind} kind={kind} />
          ))}
        </div>
      ) : null}

      <h3 className="text-lg leading-snug font-semibold">
        {/* Растянутая кнопка: клик по любому месту карточки открывает инсайт. */}
        <button
          type="button"
          onClick={() => onSelect(item.insight_id)}
          className="text-left outline-none after:absolute after:inset-0 after:rounded-card"
        >
          {cleanDisplayText(item.title)}
        </button>
      </h3>

      {item.preview ? (
        <p className="line-clamp-3 text-sm text-muted-foreground">{cleanDisplayText(item.preview)}</p>
      ) : null}

      <ImpactCompact impact={item.impact} />
      <MatchedBadge codes={item.matched_features} />

      <p className="text-xs text-muted-foreground">{source}</p>

      <FeedbackButtons
        className="relative z-10 mt-auto pt-1"
        insightId={item.insight_id}
        clientId={clientId}
      />
    </article>
  );
}
