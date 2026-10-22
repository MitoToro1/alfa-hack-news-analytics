import type { ClientInfo } from "@/mocks/registry";

interface ClientSwitcherProps {
  clients: ClientInfo[];
  value: string;
  onChange: (clientId: string) => void;
}

/** Выбор клиента в шапке: после выбора лента, главная и инсайты меняются под него. */
export function ClientSwitcher({ clients, value, onChange }: ClientSwitcherProps) {
  if (clients.length === 0) return null;
  return (
    <div className="flex items-center justify-end gap-2 text-sm">
      <label htmlFor="client-switcher" className="text-muted-foreground">
        Клиент
      </label>
      <select
        id="client-switcher"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 max-w-[16rem] min-w-0 rounded-full border border-border bg-card px-3 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {clients.map((c) => (
          <option key={c.client_id} value={c.client_id}>
            {c.client_id} · {c.company_name === c.client_id ? "клиент" : c.company_name}
          </option>
        ))}
      </select>
    </div>
  );
}
