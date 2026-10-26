import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Страница не найдена — Альфа-Бизнес",
};

export default function NotFound() {
  return (
    <main className="flex min-h-full items-center justify-center bg-page p-6">
      <section className="flex max-w-md flex-col gap-3 rounded-card bg-card p-6">
        <p className="text-xs font-bold tracking-wide text-alfa-red uppercase">Ошибка 404</p>
        <h1 className="text-2xl leading-tight font-bold">Страница не найдена</h1>
        <p className="text-sm text-muted-foreground">
          Такой страницы нет: возможно, ссылка устарела или в адресе опечатка.
        </p>
        <p className="text-sm text-muted-foreground">Вернитесь на главную и выберите нужный раздел.</p>
        <Link href="/" className="w-fit font-medium text-bank hover:underline">
          На главную
        </Link>
      </section>
    </main>
  );
}
