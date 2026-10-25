import { cn } from "@/lib/utils";
import type { InsightKind } from "@/lib/insight-kind";

const KINDS: Record<InsightKind, { label: string; className: string }> = {
  risk: { label: "Риск", className: "bg-risk-soft text-risk" },
  opportunity: { label: "Возможность", className: "bg-opportunity-soft text-opportunity" },
};

export function KindLabel({ kind }: { kind: InsightKind }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold",
        KINDS[kind].className,
      )}
    >
      {KINDS[kind].label}
    </span>
  );
}
