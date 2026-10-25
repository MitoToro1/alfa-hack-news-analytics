"use client";

import { useCallback, useEffect, useState } from "react";

export type AsyncState<T> =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ok"; data: T };

/**
 * Загружает данные при смене `load` (оборачивайте load в useCallback).
 * Пока результат относится к старому `load`, отдаём "loading".
 */
export function useAsyncData<T>(load: () => Promise<T>): {
  state: AsyncState<T>;
  retry: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const [result, setResult] = useState<{
    load: () => Promise<T>;
    attempt: number;
    state: AsyncState<T>;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    load()
      .then((data) => {
        if (!cancelled) setResult({ load, attempt, state: { status: "ok", data } });
      })
      .catch(() => {
        if (!cancelled) setResult({ load, attempt, state: { status: "error" } });
      });
    return () => {
      cancelled = true;
    };
  }, [load, attempt]);

  const state: AsyncState<T> =
    !result || result.load !== load || result.attempt !== attempt
      ? { status: "loading" }
      : result.state;

  return { state, retry };
}
