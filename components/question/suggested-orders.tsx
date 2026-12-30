/** The open orders an invoice without a PO number could belong to, and what speaks for and against each one. */
import { Icon } from "@/components/icons";
import { Money } from "@/components/ui/money";
import { midSentence } from "@/lib/client/format";
import { number } from "@/lib/rules/words";
import type { SuggestedOrder } from "@/lib/views";

export function SuggestedOrders({ orders }: { orders: SuggestedOrder[] }) {
  return (
    <div className="mt-3 space-y-5">
      {orders.map((order) => (
        <div key={order.number} className="grid gap-x-6 gap-y-3 xl:grid-cols-[minmax(0,1fr)_18.5rem]">
          <div>
            <h3 className="mb-1.5 font-medium">Why {order.number}</h3>
            <Reasons reasons={order.reasons} />
          </div>
          <OrderLines order={order} />
        </div>
      ))}
    </div>
  );
}

function Reasons({ reasons }: Pick<SuggestedOrder, "reasons">) {
  return (
    <ul className="space-y-1.5">
      {reasons.map(({ fits, text }) => (
        <li key={text} className="flex gap-2 text-ink-soft">
          <Icon name={fits ? "check" : "alert"} className={`mt-0.5 ${fits ? "text-approved-dot" : "text-held-dot"}`} />
          <span><span className="sr-only">{fits ? "For: " : "Against: "}</span>{text}</span>
        </li>
      ))}
    </ul>
  );
}

function OrderLines({ order }: { order: SuggestedOrder }) {
  return (
    <div className="self-start rounded-md border border-rule bg-sunken px-3 py-2">
      <p className="flex justify-between gap-3 border-b border-rule pb-1 font-medium">
        <span>{order.number}, {midSentence(order.title)}</span>
        <Money paise={order.value} />
      </p>
      <ul className="mt-1.5 grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-2.5 gap-y-0.5 text-xs text-ink-soft">
        {order.lines.map((line) => (
          <li key={line.lineNo} className="col-span-3 grid grid-cols-subgrid">
            <span className="text-right tabular-nums">{number(line.qty)}</span>
            <span>{line.description}</span>
            <Money paise={line.amount} />
          </li>
        ))}
      </ul>
    </div>
  );
}
