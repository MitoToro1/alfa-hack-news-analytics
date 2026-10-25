"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { askAgent, type TraceTotals } from "@/lib/api";
import type { MockMode } from "@/lib/mock-mode";
import {
  getDisplaySteps,
  isFailedStep,
} from "@/lib/agent-trace";
import { TRACE_STEP_MS } from "@/components/trace/TracePlayback";
import { answerLength, tokenizeAnswer } from "@/lib/answer-text";
import type { AgentAnswer } from "@/lib/types";
import type { InsightDetail, TraceStep } from "@/types/insight";

export interface ChatTurn {
  id: number;
  question: string;
  loading: boolean;
  error: boolean;
  trace: TraceStep[];
  traceTotals: TraceTotals | null;
  answer: AgentAnswer | null;
  /** Ответ взят из демо-мока: агент недоступен. */
  demo: boolean;
  /** Сколько шагов уже завершено (следующий по очереди — «крутится»). */
  doneCount: number;
  /** Сколько «единиц» ответа уже напечатано. */
  typedUnits: number;
}

export type TurnPhase = "loading" | "error" | "steps" | "typing" | "failed" | "finished";

const TYPING_TICK_MS = 25;
const TYPING_UNITS_PER_TICK = 2;

export function getTurnPhase(turn: ChatTurn): TurnPhase {
  if (turn.loading) return "loading";
  if (turn.error) return "error";
  const steps = getDisplaySteps(turn.trace);
  if (turn.doneCount < steps.length) return "steps";
  const last = steps[steps.length - 1];
  if (last && isFailedStep(last)) return "failed";
  if (!turn.answer) return "finished";
  const total = answerLength(tokenizeAnswer(turn.answer.text));
  return turn.typedUnits < total ? "typing" : "finished";
}

/**
 * История чата. Шаги появляются по очереди, потом ответ печатается постепенно.
 * Состояние живёт выше панели, поэтому не теряется при сворачивании.
 */
export type ChatIdle = "loading" | "error" | "ready";

export function useAgentChat(
  mockMode: MockMode | null = null,
  insightId?: string,
  insight: InsightDetail | null = null,
) {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [idle, setIdle] = useState<ChatIdle>(() =>
    mockMode === "loading" ? "loading" : mockMode === "error" ? "error" : "ready",
  );
  const nextId = useRef(0);

  const active = turns[turns.length - 1];
  const activePhase = active ? getTurnPhase(active) : "finished";
  const busy = activePhase === "loading" || activePhase === "steps" || activePhase === "typing";

  const updateTurn = useCallback(
    (id: number, patch: (turn: ChatTurn) => ChatTurn) => {
      setTurns((prev) => prev.map((t) => (t.id === id ? patch(t) : t)));
    },
    [],
  );

  const ask = useCallback(
    (question: string): boolean => {
      const text = question.trim();
      if (!text || busy) return false;
      nextId.current += 1;
      const id = nextId.current;
      setTurns((prev) => [
        ...prev,
        {
          id,
          question: text,
          loading: true,
          error: false,
          trace: [],
          traceTotals: null,
          answer: null,
          demo: false,
          doneCount: 0,
          typedUnits: 0,
        },
      ]);
      askAgent(text, insightId, mockMode, insight)
        .then(({ trace, traceTotals, answer, demo }) =>
          updateTurn(id, (t) => ({ ...t, loading: false, trace, traceTotals, answer, demo })),
        )
        .catch(() => updateTurn(id, (t) => ({ ...t, loading: false, error: true })));
      return true;
    },
    [busy, mockMode, insightId, insight, updateTurn],
  );

  const turnsRef = useRef(turns);
  useEffect(() => {
    turnsRef.current = turns;
  }, [turns]);

  /** Повторяет последний неудачный вопрос. Если вопросов ещё нет — запрос агента заново. */
  const retry = useCallback(() => {
    const last = turnsRef.current[turnsRef.current.length - 1];
    if (last?.error && !busy) {
      updateTurn(last.id, (t) => ({
        ...t,
        loading: true,
        error: false,
        trace: [],
        traceTotals: null,
        answer: null,
        demo: false,
        doneCount: 0,
        typedUnits: 0,
      }));
      askAgent(last.question, insightId, mockMode, insight)
        .then(({ trace, traceTotals, answer, demo }) =>
          updateTurn(last.id, (t) => ({ ...t, loading: false, trace, traceTotals, answer, demo })),
        )
        .catch(() => updateTurn(last.id, (t) => ({ ...t, loading: false, error: true })));
      return;
    }
    if (turnsRef.current.length > 0 || busy) return;
    setIdle("loading");
    askAgent("", insightId, mockMode, insight)
      .then(() => setIdle("ready"))
      .catch(() => setIdle("error"));
  }, [busy, mockMode, insightId, insight, updateTurn]);

  // Двигаем анимацию последнего хода: следующий шаг или следующая порция текста.
  useEffect(() => {
    if (!active) return undefined;
    const phase = getTurnPhase(active);
    let delay: number;
    let patch: (turn: ChatTurn) => ChatTurn;
    if (phase === "steps") {
      const steps = getDisplaySteps(active.trace);
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      delay = reduced ? 0 : TRACE_STEP_MS;
      patch = (t) => ({
        ...t,
        doneCount: reduced ? steps.length : t.doneCount + 1,
      });
    } else if (phase === "typing") {
      delay = TYPING_TICK_MS;
      patch = (t) => ({ ...t, typedUnits: t.typedUnits + TYPING_UNITS_PER_TICK });
    } else {
      return undefined;
    }
    const timer = setTimeout(() => updateTurn(active.id, patch), delay);
    return () => clearTimeout(timer);
  }, [active, updateTurn]);

  return { turns, busy, ask, retry, idle };
}
