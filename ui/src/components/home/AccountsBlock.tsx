import { DEMO_ACCOUNTS } from "@/demo/demo-home";

/** Счета клиента. Суммы демонстрационные (см. src/demo/demo-home.ts). */
export function AccountsBlock() {
  return (
    <section
      aria-label="Счета"
      tabIndex={0}
      className="rounded-card outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-alfa-red"
    >
      <ul className="grid grid-cols-1 gap-3 @xl:grid-cols-3">
        {DEMO_ACCOUNTS.map((account) => (
          <li key={account.id} className="rounded-card bg-card p-5">
            <p className="text-sm text-muted-foreground">{account.title}</p>
            <p className="mt-2 text-2xl leading-tight font-bold">{account.amount}</p>
          </li>
        ))}
      </ul>
      <p className="mt-2 px-1 text-xs text-muted-foreground">
        Демо-значения для показа, не данные клиента
      </p>
    </section>
  );
}
