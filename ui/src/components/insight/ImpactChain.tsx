import { cleanDisplayText } from "@/utils/display-text";
import type { ImpactStep } from "@/types/insight";
import { InsightSection } from "./InsightSection";

/** Карта влияния: шаги слева направо со стрелками (на узкой ширине — сверху вниз). */
export function ImpactChain({ steps }: { steps: ImpactStep[] | undefined }) {
  if (!steps || steps.length === 0) return null;
  const ordered = [...steps].sort((a, b) => a.step - b.step);

  return (
    <InsightSection title="Карта влияния">
      <div className="@container">
        <ol className="flex flex-col items-stretch gap-1 @xl:flex-row">
          {ordered.map((item, i) => (
            <li key={`${item.step}-${i}`} className="flex min-w-0 flex-col items-stretch gap-1 @xl:flex-1 @xl:flex-row">
              <div className="min-w-0 flex-1 rounded-lg bg-page p-3">
                <p className="text-xs font-semibold text-alfa-red">Шаг {item.step}</p>
                <p className="mt-1 text-sm leading-snug font-semibold">{cleanDisplayText(item.title)}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {cleanDisplayText(item.description)}
                </p>
              </div>
              {i < ordered.length - 1 ? (
                <span
                  aria-hidden="true"
                  className="flex shrink-0 items-center justify-center text-lg text-muted-foreground @xl:self-center"
                >
                  <span className="@xl:hidden">↓</span>
                  <span className="hidden @xl:inline">→</span>
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      </div>
    </InsightSection>
  );
}
