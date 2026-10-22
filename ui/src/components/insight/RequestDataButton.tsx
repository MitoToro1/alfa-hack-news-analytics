"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const TOAST_MS = 3500;

/**
 * «Запросить у клиента». Бэка для запроса пока нет — показываем только тост.
 */
export function RequestDataButton({ className }: { className?: string }) {
  const [sent, setSent] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  function onClick() {
    setSent(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSent(false), TOAST_MS);
  }

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "h-9 w-fit rounded-full bg-foreground px-4 text-sm font-semibold text-background transition-colors outline-none hover:brightness-110 focus-visible:ring-3 focus-visible:ring-ring/50",
          className,
        )}
      >
        Запросить у клиента
      </button>
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-foreground px-5 py-2.5 text-sm text-background shadow-lg transition-opacity duration-200",
          sent ? "opacity-100" : "opacity-0",
        )}
      >
        {sent ? "Запрос отправлен менеджеру" : ""}
      </div>
    </>
  );
}
