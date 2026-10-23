import { cleanDisplayText } from "@/utils/display-text";
import { getKinds } from "@/lib/insight-kind";
import { KindLabel } from "@/components/news/KindLabel";
import type { InsightCard } from "@/types/insight";

interface WeeklyInsightCardProps {
  item: InsightCard;
  onOpen: (insightId: string) => void;
}

/** Мини-карточка инсайта на главной: клик открывает сам инсайт. */
export function WeeklyInsightCard({ item, onOpen }: WeeklyInsightCardProps) {
  const kinds = getKinds(item);
  return (
    <button
      type="button"
      onClick={() => onOpen(item.insight_id)}
      className="weekly-card flex h-full w-full flex-col gap-2 rounded-2xl bg-page p-4 text-left transition-shadow hover:shadow-md"
    >
      {kinds.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {kinds.map((kind) => (
            <KindLabel key={kind} kind={kind} />
          ))}
        </div>
      ) : null}
      <h3 className="text-base leading-snug font-semibold">{cleanDisplayText(item.title)}</h3>
      {item.preview ? (
        <p className="line-clamp-3 text-sm text-muted-foreground">{cleanDisplayText(item.preview)}</p>
      ) : null}
    </button>
  );
}
