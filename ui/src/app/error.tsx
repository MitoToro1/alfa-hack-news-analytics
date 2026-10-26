"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-full items-center justify-center bg-page p-6">
      <section role="alert" className="flex max-w-md flex-col gap-3 rounded-card bg-card p-6">
        <p className="text-xs font-bold tracking-wide text-alfa-red uppercase">Ошибка</p>
        <h1 className="text-2xl leading-tight font-bold">Что-то пошло не так</h1>
        <p className="text-sm text-muted-foreground">
          Страница не смогла отобразиться из-за внутренней ошибки.
        </p>
        <p className="text-sm text-muted-foreground">
          Нажмите «Повторить». Если не поможет, вернитесь на главную.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={() => reset()} className="rounded-xl">
            Повторить
          </Button>
          <Link href="/" className="font-medium text-bank hover:underline">
            На главную
          </Link>
        </div>
      </section>
    </main>
  );
}
