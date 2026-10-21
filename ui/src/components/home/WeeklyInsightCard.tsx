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
    <article className="relative flex h-full flex-col gap-2 rounded-2xl bg-page p-4 transition-shadow focus-within:ring-2 focus-within:ring-alfa-red/40 hover:shadow-md">
      {kinds.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {kinds.map((kind) => (
            <KindLabel key={kind} kind={kind} />
          ))}
        </div>
      ) : null}
      <h3 className="text-base leading-snug font-semibold">
        <button
          type="button"
          onClick={() => onOpen(item.insight_id)}
          className="text-left outline-none after:absolute after:inset-0 after:rounded-2xl"
        >
          {item.title}
        </button>
      </h3>
      {item.preview ? (
        <p className="line-clamp-3 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">Почему вам: </span>
          {item.preview}
        </p>
      ) : null}
    </article>
  );
}
