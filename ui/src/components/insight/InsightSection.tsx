import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "plain" | "fact" | "bank" | "ai";

const TONE_CLASSES: Record<Tone, string> = {
  plain: "border-border bg-card",
  fact: "border-fact/30 bg-fact-soft",
  bank: "border-alfa-red/30 bg-alfa-red-soft",
  ai: "border-ai/30 bg-ai-soft",
};

interface InsightSectionProps {
  title: string;
  tone?: Tone;
  /** Метка автора блока: «Подтверждено», «Альфа-Банк», «AI». */
  tag?: string;
  children: ReactNode;
}

export function InsightSection({
  title,
  tone = "plain",
  tag,
  children,
}: InsightSectionProps) {
  return (
    <section className={cn("rounded-lg border p-4", TONE_CLASSES[tone])}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        {tag ? (
          <span className="rounded-full border border-current/30 px-2 py-0.5 text-xs font-medium opacity-80">
            {tag}
          </span>
        ) : null}
      </div>
      {children}
    </section>
  );
}
