import { cn } from "@/lib/utils";
import type { FeedFilter } from "@/lib/insight-kind";

const FILTERS: { value: FeedFilter; label: string }[] = [
  { value: "all", label: "Все" },
  { value: "risk", label: "Риски" },
  { value: "opportunity", label: "Возможности" },
];

interface FeedFiltersProps {
  value: FeedFilter;
  onChange: (value: FeedFilter) => void;
}

export function FeedFilters({ value, onChange }: FeedFiltersProps) {
  return (
    <div role="group" aria-label="Фильтр ленты" className="flex flex-wrap gap-2">
      {FILTERS.map((filter) => (
        <button
          key={filter.value}
          type="button"
          aria-pressed={value === filter.value}
          onClick={() => onChange(filter.value)}
          className={cn(
            "h-9 rounded-full px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            value === filter.value
              ? "bg-foreground text-background"
              : "bg-card text-foreground hover:bg-card/70",
          )}
        >
          {filter.label}
        </button>
      ))}
    </div>
  );
}
