import { getImportance } from "@/lib/importance";
import { cn } from "@/lib/utils";
import type { InsightCard } from "@/types/insight";
import { ImportanceBadge } from "./ImportanceBadge";

interface NewsListItemProps {
  item: InsightCard;
  selected: boolean;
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

export function NewsListItem({ item, selected, onSelect }: NewsListItemProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(item.insight_id)}
      className={cn(
        "w-full rounded-lg border bg-card p-4 text-left transition-colors hover:border-alfa-red/50",
        selected && "border-alfa-red bg-alfa-red-soft",
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <ImportanceBadge importance={getImportance(item.relevance_score)} />
        <span className="text-xs text-muted-foreground">
          {formatDate(item.published_at)}
        </span>
      </div>
      <div className="text-sm font-semibold leading-snug">{item.title}</div>
      {item.preview ? (
        <p className="mt-2 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">Почему важно: </span>
          {item.preview}
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
        <span>{SOURCE_LABELS[item.source_type] ?? item.source_type}</span>
        <span>Рисков: {item.risks_count}</span>
        <span>Возможностей: {item.opportunities_count}</span>
      </div>
    </button>
  );
}
