/** Ordered, received, already billed, this invoice: four figures drawn to the same scale, so a gap is easy to see. */
import Link from "next/link";
import { Panel } from "@/components/panel";
import { Table, Td, Th } from "@/components/table";
import { quantity } from "@/lib/client/format";
import { formatRupees } from "@/lib/money";
import type { Decision, Paise } from "@/lib/types";
import type { OrderStripLine, RunDetail } from "@/lib/views";

type Order = NonNullable<RunDetail["order"]>;

interface Figure {
  label: string;
  value: number;
  text: string;
  /** The part of the value that goes past what is allowed. */
  over?: number;
}

export function OrderStrip({ order, decision }: { order: Order; decision: Decision }) {
  const matchNotes = decision.lineMatches.filter((match) => match.how === "bundle" || match.how === "person" || match.how === "none");
  return (
    <Panel title={`Order ${order.number}`} aside={<Link href={`/orders/${order.number}`} className="text-accent underline underline-offset-4">Open the order</Link>}>
      <p className="mb-4 text-sm text-ink-soft">
        {order.title}. {formatRupees(order.value)} before tax, {order.usedBefore > 0 ? `${formatRupees(order.usedBefore)} already billed.` : "nothing billed before this."}
      </p>
      {order.kind === "service" && <ServiceFigures order={order} thisInvoice={decision.ledger.taxable} />}
      {order.kind === "goods" && (order.lines.length === 1 ? <GoodsLine line={order.lines[0]} /> : <GoodsTable lines={order.lines} />)}
      {matchNotes.map((match) => <p key={match.invoiceLineNo} className="mt-3 text-sm text-ink-soft">{match.note}</p>)}
    </Panel>
  );
}

function GoodsLine({ line }: { line: OrderStripLine }) {
  const over = Math.max(0, Math.min(line.thisInvoice, line.billedBefore + line.thisInvoice - line.accepted));
  const priceDiffers = line.invoicePrice !== null && line.invoicePrice !== line.poPrice;
  const figure = (label: string, value: number) => ({ label, value, text: value.toLocaleString("en-IN") });
  return (
    <>
      <p className="mb-3 flex flex-wrap justify-between gap-x-4 text-sm">
        <span className="font-medium">{line.description}</span>
        <span className="tabular-nums text-ink-soft">
          {priceDiffers ? `${formatRupees(line.invoicePrice!)} on the invoice, ${formatRupees(line.poPrice)} on the order` : `${formatRupees(line.poPrice)} per ${line.unit}`}
        </span>
      </p>
      <Figures figures={[
        figure("Ordered", line.ordered),
        figure("Received", line.accepted),
        figure("Already billed", line.billedBefore),
        { ...figure("This invoice", line.thisInvoice), over },
      ]} />
      {over > 0 && <p className="mt-3 text-sm">{quantity(over, line.unit)} {line.billedBefore > 0 ? "more than was received and not yet billed." : "billed but not received."}</p>}
      {line.rejected > 0 && <p className="mt-1 text-sm text-ink-soft">{quantity(line.rejected, line.unit)} arrived but not accepted.</p>}
    </>
  );
}

/** An order with several lines is easier to scan as a table. */
function GoodsTable({ lines }: { lines: OrderStripLine[] }) {
  return (
    <Table label="Ordered, received and billed, for each line of the order">
      <thead>
        <tr><Th>Order line</Th><Th number>Ordered</Th><Th number>Received</Th><Th number>Already billed</Th><Th number>This invoice</Th></tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <tr key={line.lineNo}>
            <Td>{line.description}</Td>
            {[line.ordered, line.accepted, line.billedBefore, line.thisInvoice].map((quantity, i) => <Td key={i} number>{quantity.toLocaleString("en-IN")}</Td>)}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

/** Services have no goods to count, so the same strip is drawn in rupees. */
function ServiceFigures({ order, thisInvoice }: { order: Order; thisInvoice: Paise }) {
  const over = Math.max(0, order.usedBefore + thisInvoice - order.value);
  const figure = (label: string, value: number) => ({ label, value, text: formatRupees(value) });
  return (
    <>
      <Figures figures={[
        figure("Order value", order.value),
        figure("Already billed", order.usedBefore),
        { ...figure("This invoice", thisInvoice), over },
      ]} />
      {over > 0 && <p className="mt-3 text-sm">{formatRupees(over)} more than the order has left.</p>}
    </>
  );
}

function Figures({ figures }: { figures: Figure[] }) {
  const most = Math.max(...figures.map((figure) => figure.value), 1);
  const width = (value: number) => ({ width: `${(value / most) * 100}%` });
  return (
    <dl className="grid grid-cols-2 gap-x-5 gap-y-4 sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none">
      {figures.map(({ label, value, text, over = 0 }) => (
        <div key={label}>
          <dt className="text-xs text-ink-soft">{label}</dt>
          <dd>
            <span className="text-lg font-medium tabular-nums">{text}</span>
            <span aria-hidden="true" className="mt-1 flex h-2 gap-0.5 border-l border-rule-strong">
              {value > over && <span className={`${label === "This invoice" ? "bg-accent" : "bg-rule-strong"} ${over ? "" : "rounded-r-sm"}`} style={width(value - over)} />}
              {over > 0 && <span className="rounded-r-sm bg-held" style={width(over)} />}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
