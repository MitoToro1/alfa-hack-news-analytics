import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "plain" | "ai";

const TONE_CLASSES: Record<Tone, string> = {
  plain: "bg-card",
  ai: "bg-ai-soft",
};

interface InsightSectionProps {
  title: string;
  tone?: Tone;
  /** Метка автора блока, например «AI». */
  tag?: string;
  children: ReactNode;
}

/** Белая карточка с заголовком — основа блоков страницы инсайта. */
export function InsightSection({
  title,
  tone = "plain",
  tag,
  children,
}: InsightSectionProps) {
  return (
    <section className={cn("rounded-card p-5", TONE_CLASSES[tone])}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {tag ? (
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-xs font-semibold",
              tone === "ai" && "bg-ai/10 text-ai",
            )}
          >
            {tag}
          </span>
        ) : null}
      </div>
      {children}
    </section>
  );
}
