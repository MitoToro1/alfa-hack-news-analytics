"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cleanDisplayText } from "@/utils/display-text";
import type { InsightDetail } from "@/types/insight";

function formatRub(value: number): string {
  return `${Math.round(value).toLocaleString("ru-RU")} ₽`;
}

/** Короткий текст разбора для вставки в письмо или чат. */
export function insightSummaryText(detail: InsightDetail): string {
  const { insight } = detail;
  const lines: string[] = [cleanDisplayText(insight.event.title)];
  const score = Math.round((Number(insight.relevance?.score) || 0) * 100);
  lines.push(`Релевантность: ${score}%`);
  const why = insight.interpretation?.why_it_matters?.text;
  if (why) lines.push(`Почему важно: ${cleanDisplayText(why)}`);
  const list = (title: string, items: { text: string }[] | undefined) => {
    if (!items?.length) return;
    lines.push(`${title}:`);
    items.slice(0, 3).forEach((item) => lines.push(`— ${cleanDisplayText(item.text)}`));
  };
  list("Риски", insight.interpretation?.risks);
  list("Возможности", insight.interpretation?.opportunities);
  list("Что сделать", insight.interpretation?.actions);
  const amount = insight.impact?.amount_rub;
  if (typeof amount === "number") lines.push(`Оценка эффекта: ${formatRub(amount)} за ${insight.impact?.period ?? "квартал"}`);
  const url = insight.event.source_url;
  if (url) lines.push(`Источник: ${url}`);
  return lines.join("\n");
}

export function CopyInsightButton({ detail }: { detail: InsightDetail }) {
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(insightSummaryText(detail));
      setState("done");
    } catch {
      setState("fail");
    }
    window.setTimeout(() => setState("idle"), 2000);
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={() => void copy()} className="w-fit rounded-xl">
      {state === "done" ? "Скопировано" : state === "fail" ? "Не удалось скопировать" : "Скопировать разбор"}
    </Button>
  );
}
