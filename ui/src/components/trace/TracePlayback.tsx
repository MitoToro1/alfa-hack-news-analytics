"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

/** Пауза между шагами на экране. Не связана с duration_ms из трейса. */
export const TRACE_STEP_MS = 600;

export interface TracePlayStep {
  index: number;
  label: string;
  summary?: string;
  /** Реальная длительность шага, показываем в секундах. */
  durationMs?: number;
  resultStatus?: string;
  tools?: string[];
  model?: string;
}

interface TracePlaybackProps {
  steps: TracePlayStep[];
  /**
   * playback — все шаги уже есть, показываем по очереди.
   * live — рисуем то, что уже пришло с бэка; последний крутится, пока settled=false.
   */
  mode?: "playback" | "live";
  /** Для live: прогон закончен, у последнего шага можно ставить галочку. */
  settled?: boolean;
  totalDurationMs?: number;
  totalCostRub?: number;
  /** Новый ключ — новый прогон. Тот же ключ не перезапускает анимацию при ререндере. */
  runKey: string;
  title?: string;
  variant?: "card" | "compact";
}

type Mark = "run" | "ok" | "warn" | "fail";

function stepMark(status: string | undefined, running: boolean): Mark {
  if (running) return "run";
  const value = (status ?? "").toLowerCase();
  if (value === "ok") return "ok";
  if (value === "failed" || value === "error") return "fail";
  return "warn";
}

function formatSeconds(ms: number | undefined): string {
  const seconds = (Number(ms) || 0) / 1000;
  const digits = seconds >= 1 ? 1 : 3;
  return `${seconds.toLocaleString("ru-RU", {
    maximumFractionDigits: digits,
    minimumFractionDigits: seconds >= 1 ? 1 : 0,
  })} с`;
}

function formatRub(value: number): string {
  return `${value.toLocaleString("ru-RU", { maximumFractionDigits: 4 })} ₽`;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

interface PlaybackStore {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => number;
  start: (runKey: string, count: number, reduced: boolean) => void;
  replay: () => void;
  stop: () => void;
}

function createPlaybackStore(): PlaybackStore {
  let cursor = 0;
  let count = 0;
  let reduced = false;
  let startedKey: string | null = null;
  let timer: number | undefined;
  const listeners = new Set<() => void>();

  function emit(): void {
    listeners.forEach((listener) => listener());
  }

  function clearTimer(): void {
    if (timer !== undefined) window.clearTimeout(timer);
    timer = undefined;
  }

  function schedule(): void {
    clearTimer();
    if (reduced || cursor >= count) return;
    timer = window.setTimeout(() => {
      cursor += 1;
      emit();
      schedule();
    }, TRACE_STEP_MS);
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => cursor,
    start(runKey, nextCount, nextReduced) {
      count = nextCount;
      reduced = nextReduced;
      if (startedKey !== runKey) {
        startedKey = runKey;
        cursor = reduced ? count : 0;
        emit();
      } else if (reduced && cursor < count) {
        cursor = count;
        emit();
      }
      if (!timer && cursor < count && !reduced) schedule();
    },
    replay() {
      if (reduced || count === 0) return;
      clearTimer();
      cursor = 0;
      emit();
      schedule();
    },
    stop: clearTimer,
  };
}

function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    (listener) => {
      const media = window.matchMedia("(prefers-reduced-motion: reduce)");
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    },
    prefersReducedMotion,
    () => false,
  );
}

function StepIcon({ mark }: { mark: Mark }) {
  if (mark === "run") {
    return (
      <span
        aria-hidden
        className="block size-4 animate-spin rounded-full border-2 border-alfa-red border-t-transparent motion-reduce:animate-none"
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-4 items-center justify-center rounded-full text-[10px] font-bold leading-none text-white",
        mark === "ok" && "bg-opportunity",
        mark === "warn" && "bg-importance-medium",
        mark === "fail" && "bg-risk",
      )}
    >
      {mark === "fail" ? "✕" : "✓"}
    </span>
  );
}

/**
 * Проигрывание шагов агента. Одни и те же шаги можно отдать из мока
 * или наращивать по мере живого прогона (mode="live").
 */
export function TracePlayback({
  steps,
  mode = "playback",
  settled = true,
  totalDurationMs,
  totalCostRub,
  runKey,
  title,
  variant = "card",
}: TracePlaybackProps) {
  const reduced = usePrefersReducedMotion();
  const [store] = useState(createPlaybackStore);
  const ordered = [...steps].sort((a, b) => a.index - b.index);
  const cursor = useSyncExternalStore(store.subscribe, store.getSnapshot, () => ordered.length);

  useEffect(() => {
    if (mode !== "playback") return undefined;
    store.start(runKey, ordered.length, reduced);
    return () => store.stop();
  }, [store, mode, runKey, ordered.length, reduced]);

  const live = mode === "live";
  const doneCount = live || reduced ? ordered.length : Math.min(cursor, ordered.length);
  const finished = live ? settled && ordered.length > 0 : doneCount >= ordered.length;
  const visibleCount = finished ? ordered.length : Math.min(ordered.length, doneCount + 1);
  const showTotals =
    finished && (typeof totalDurationMs === "number" || typeof totalCostRub === "number");

  if (ordered.length === 0) return null;

  return (
    <div className={variant === "compact" ? "rounded-lg border bg-secondary/40 p-3" : undefined}>
      {title ? (
        <h3 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">{title}</h3>
      ) : null}
      <ol
        className={cn("flex flex-col", variant === "compact" ? "gap-2" : "mt-3 gap-2")}
        aria-live="polite"
      >
        {ordered.slice(0, visibleCount).map((step, index) => {
          const running = !finished && index === visibleCount - 1;
          const mark = stepMark(step.resultStatus, running);
          return (
            <li
              key={step.index}
              className={cn(
                "text-sm",
                variant === "card" && "rounded-2xl bg-page px-3 py-2",
                variant === "compact" && "flex gap-2",
              )}
            >
              {variant === "compact" ? (
                <span className="mt-0.5 shrink-0">
                  <StepIcon mark={mark} />
                </span>
              ) : null}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span
                  className={cn(
                    "flex items-center gap-2 font-medium",
                    running && "text-alfa-red",
                  )}
                >
                  {variant === "card" ? <StepIcon mark={mark} /> : null}
                  <span>
                    {variant === "card" ? `${step.index}. ` : ""}
                    {step.label}
                    {running ? "…" : ""}
                  </span>
                </span>
                  {!running && typeof step.durationMs === "number" ? (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatSeconds(step.durationMs)}
                    </span>
                  ) : null}
                </div>
                {!running && step.tools && step.tools.length > 0 ? (
                  <p className="mt-1 text-xs text-muted-foreground">{step.tools.join(", ")}</p>
                ) : null}
                {!running && step.model ? (
                  <p className="mt-1 text-xs text-muted-foreground">{step.model}</p>
                ) : null}
                {!running && step.summary ? (
                  <p className="mt-1 text-xs text-muted-foreground">{step.summary}</p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      {showTotals ? (
        <p className="mt-3 text-sm text-muted-foreground">
          {[
            typeof totalDurationMs === "number" ? formatSeconds(totalDurationMs) : "",
            typeof totalCostRub === "number" ? formatRub(totalCostRub) : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      ) : null}
      {mode === "playback" ? (
        <button
          type="button"
          onClick={() => store.replay()}
          disabled={!finished}
          className="mt-3 h-8 rounded-full bg-page px-3 text-xs font-medium text-foreground outline-none hover:brightness-95 focus-visible:ring-2 focus-visible:ring-alfa-red disabled:opacity-50"
        >
          Повторить анимацию
        </button>
      ) : null}
    </div>
  );
}
