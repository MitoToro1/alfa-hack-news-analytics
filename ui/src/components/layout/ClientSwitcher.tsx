import type { ClientInfo } from "@/mocks/registry";
import { clientPublicLabel } from "@/utils/client-label";

interface ClientSwitcherProps {
  clients: ClientInfo[];
  value: string;
  onChange: (clientId: string) => void;
}

/** Выбор клиента в шапке: после выбора лента, главная и инсайты меняются под него. */
export function ClientSwitcher({ clients, value, onChange }: ClientSwitcherProps) {
  if (clients.length === 0) return null;
  return (
    <div className="flex w-full min-w-0 max-w-full items-center justify-end gap-2 text-sm">
      <label htmlFor="client-switcher" className="shrink-0 text-muted-foreground">
        Клиент
      </label>
      <select
        id="client-switcher"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full min-w-0 max-w-full truncate overflow-hidden rounded-full border border-border bg-card px-3 text-sm font-medium text-ellipsis outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:w-auto md:max-w-[36rem]"
      >
        {clients.map((c) => (
          <option key={c.client_id} value={c.client_id}>
            {clientPublicLabel(c.client_id)}
          </option>
        ))}
      </select>
    </div>
  );
}
