"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/** Индикация ожидания. С ответом сервера не связана. */
const STEPS = [
  "Читаю новость",
  "Ищу связь с профилем клиента",
  "Считаю влияние в рублях",
  "Проверяю вывод (критик)",
  "Собираю карточку",
] as const;

const STEP_MS = 8_000;

/** Этапы проверки: следующий становится активным примерно раз в 8 секунд. Последний ждёт ответ. */
export function CheckProgress() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (active >= STEPS.length - 1) return undefined;
    const timer = window.setTimeout(() => setActive((index) => index + 1), STEP_MS);
    return () => window.clearTimeout(timer);
  }, [active]);

  return (
    <ol className="flex flex-col gap-2" aria-label="Ход проверки">
      {STEPS.map((label, index) => {
        const state = index < active ? "done" : index === active ? "run" : "wait";
        return (
          <li
            key={label}
            aria-current={state === "run" ? "step" : undefined}
            className="flex items-center gap-2 rounded-2xl bg-page px-3 py-2 text-sm"
          >
            <StepMark state={state} />
            <span
              className={cn(
                "min-w-0",
                state === "run" && "font-medium text-alfa-red",
                state === "wait" && "text-muted-foreground",
              )}
            >
              {label}
              {state === "run" ? "…" : ""}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function StepMark({ state }: { state: "done" | "run" | "wait" }) {
  if (state === "run") {
    return (
      <span
        aria-hidden
        className="block size-4 shrink-0 animate-spin rounded-full border-2 border-alfa-red border-t-transparent motion-reduce:animate-none"
      />
    );
  }
  if (state === "done") {
    return (
      <span
        aria-hidden
        className="flex size-4 shrink-0 items-center justify-center rounded-full bg-opportunity text-[10px] font-bold leading-none text-white"
      >
        ✓
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className="block size-4 shrink-0 rounded-full border border-border"
    />
  );
}
