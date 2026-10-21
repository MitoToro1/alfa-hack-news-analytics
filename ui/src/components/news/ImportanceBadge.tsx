import type { Importance } from "@/lib/importance";

const LABELS: Record<Importance, string> = {
  high: "Высокая важность",
  medium: "Средняя важность",
  low: "Низкая важность",
};

const DOT_CLASSES: Record<Importance, string> = {
  high: "bg-importance-high",
  medium: "bg-importance-medium",
  low: "bg-importance-low",
};

export function ImportanceBadge({ importance }: { importance: Importance }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
      <span
        aria-hidden
        className={`size-2 rounded-full ${DOT_CLASSES[importance]}`}
      />
      {LABELS[importance] ?? "Важность не указана"}
    </span>
  );
}
