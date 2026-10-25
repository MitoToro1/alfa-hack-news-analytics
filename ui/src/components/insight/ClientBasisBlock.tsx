import type { InsightDetail } from "@/types/insight";
import { clientHeadingName } from "@/utils/client-label";

type ClientContext = InsightDetail["insight"]["client_context"];

/** «На чём основан вывод»: какие признаки компании учтены. */
export function ClientBasisBlock({ client }: { client: ClientContext }) {
  return (
    <section className="rounded-card bg-card p-5">
      <p className="text-xs text-muted-foreground">На чём основан вывод</p>
      <p className="mt-1 text-lg leading-snug font-semibold">
        {clientHeadingName(client.client_id) ?? client.client_id}
      </p>
      {client.industry ? <p className="mt-0.5 text-sm">{client.industry}</p> : null}
      {client.products?.length ? (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Продукты клиента">
          {client.products.map((product) => (
            <li key={product} className="rounded-full bg-page px-3 py-1 text-xs font-medium">
              {product}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
