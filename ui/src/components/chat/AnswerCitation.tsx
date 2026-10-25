"use client";

import type { Source } from "@/types/insight";
import { displaySourceTitle } from "@/utils/display-text";
import { visibleSources } from "@/utils/source-index";

const BASE =
  "mx-0.5 inline cursor-pointer rounded bg-muted px-1.5 text-xs font-medium text-muted-foreground hover:bg-alfa-red hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-alfa-red focus-visible:outline-none";

/** Прокручивает список источников на странице инсайта к пункту n и подсвечивает его. */
export function focusInsightSource(sourceId: string): boolean {
  const el = document.getElementById(`source-${sourceId}`);
  if (!el) return false;
  document.querySelectorAll("[data-cited-source]").forEach((node) => {
    node.removeAttribute("data-cited-source");
  });
  el.setAttribute("data-cited-source", "true");
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  window.dispatchEvent(new CustomEvent("insight-source-cited"));
  return true;
}

/** Метка [n]: ведёт к источнику на карточке, не открывает внешний адрес. */
export function AnswerCitation({
  number,
  suffix = "",
  sources,
}: {
  number: number;
  /** Точка или запятая сразу после ссылки, без пробела: «[2].» */
  suffix?: string;
  sources: Source[];
}) {
  const index = visibleSources(sources);
  const shown = index.renumber(number);
  const source = sources[number - 1];
  const canonical = source ? index.canonicalId(source.id) : null;
  if (!shown || !canonical || !source) {
    return <span className={BASE}>{`[${number}]${suffix}`}</span>;
  }
  const kept = sources.find((item) => item.id === canonical) ?? source;
  return (
    <button
      type="button"
      title={displaySourceTitle(kept)}
      onClick={() => focusInsightSource(canonical)}
      className={BASE}
    >
      {`[${shown}]${suffix}`}
    </button>
  );
}
