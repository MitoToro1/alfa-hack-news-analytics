import { displaySourceTitle } from "@/utils/display-text";
import type { Source } from "@/types/insight";

const PILL =
  "inline-flex max-w-full items-center gap-1.5 rounded-full bg-bank-soft px-3.5 py-1.5 text-sm font-medium text-bank";

/** Источники плашками; номер совпадает с номерами [1], [2] рядом с выводами. */
export function SourcePills({ sources }: { sources: Source[] }) {
  if (!sources || sources.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Источники">
      {sources.map((source, i) => {
        const content = (
          <>
            <span aria-hidden className="text-xs opacity-60">
              {i + 1}
            </span>
            <span className="truncate">{displaySourceTitle(source)}</span>
          </>
        );
        return (
          <li key={source.id} className="min-w-0 max-w-full">
            {source.url ? (
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                title={source.title}
                className={`${PILL} hover:brightness-95`}
              >
                {content}
              </a>
            ) : (
              <span title={source.title} className={PILL}>
                {content}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
