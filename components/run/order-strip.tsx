/** Ordered, received, already billed and this invoice, drawn to one scale, so a gap or an overrun is easy to see. */
import Link from "next/link";
import { BarRow, type BarPart } from "@/components/ui/bar-row";
import { Card, CardHeader } from "@/components/ui/card";
import { Row, Table, Td, Th } from "@/components/ui/table";
import { midSentence } from "@/lib/client/format";
import { formatRupees } from "@/lib/money";
import { countOf, number } from "@/lib/rules/words";
import type { Decision } from "@/lib/types";
import type { OrderStripLine, RunDetail } from "@/lib/views";

type Order = NonNullable<RunDetail["order"]>;

export function OrderStrip({ order, decision }: { order: Order; decision: Decision }) {
  // Said when one invoice line covers the whole order, or when it isn't on the order.
  const notes = decision.lineMatches.filter(({ how }) => how === "bundle" || how === "none").map(({ note }) => note);
  return (
    <Card>
      <CardHeader title={`${order.number}, ${midSentence(order.title)}`} end={<Link href={`/orders/${order.number}`} className="font-medium text-accent hover:underline">Open the order</Link>} />
      {order.kind === "service" && <ServiceBars order={order} billed={decision.ledger.taxable} />}
      {order.kind === "goods" && (order.lines.length === 1 ? <GoodsBars line={order.lines[0]} /> : <GoodsTable lines={order.lines} />)}
      {notes.length > 0 && <p className="border-t border-rule px-4 py-2.5 text-ink-soft">{notes.join(" ")}</p>}
    </Card>
  );
}

function GoodsBars({ line }: { line: OrderStripLine }) {
  const { ordered, accepted, rejected, billedBefore, thisInvoice } = line;
  return (
    <Bars
      total={Math.max(ordered, accepted, billedBefore + thisInvoice)}
      write={(quantity) => countOf(quantity, line)}
      rows={[
        { name: "Ordered", parts: [{ key: "ordered", label: "", value: ordered }] },
        { name: "Received", parts: [{ key: "received", label: "", value: accepted, tone: "accent" }], empty: "None yet" },
      ]}
      billedBefore={billedBefore}
      thisInvoice={thisInvoice}
      limit={accepted}
      // What arrived may be used up by earlier invoices, for example when a bill is sent twice.
      words={{ covered: "all received", over: billedBefore > 0 ? "more than are left to bill" : "more than were received" }}
      note={rejected > 0 ? `${countOf(rejected, line)} arrived but weren't accepted.` : undefined}
    />
  );
}

/** A service has nothing to count, so the same bars are drawn in rupees. */
function ServiceBars({ order, billed }: { order: Order; billed: number }) {
  return (
    <Bars
      total={Math.max(order.value, order.usedBefore + billed)}
      write={formatRupees}
      rows={[{ name: "Order value", parts: [{ key: "value", label: "", value: order.value }] }]}
      billedBefore={order.usedBefore}
      thisInvoice={billed}
      limit={order.value}
      words={{ covered: "within the order", over: "more than the order has left" }}
      note="Amounts are before tax."
    />
  );
}

interface BarsProps {
  /** What the full width stands for. */
  total: number;
  write: (value: number) => string;
  /** What this invoice is measured against. */
  rows: { name: string; parts: BarPart[]; empty?: string }[];
  billedBefore: number;
  thisInvoice: number;
  /** Everything billed beyond this is a problem. */
  limit: number;
  /** For the sentence under the bars, when all is covered and when it isn't. */
  words: { covered: string; over: string };
  note?: string;
}

function Bars({ total, write, rows, billedBefore, thisInvoice, limit, words, note }: BarsProps) {
  const covered = Math.min(thisInvoice, Math.max(0, limit - billedBefore));
  const over = thisInvoice - covered;
  const billed: BarPart[] = [
    { key: "before", label: "Earlier", value: billedBefore },
    { key: "covered", label: "This invoice", value: covered, tone: "approved" },
    { key: "over", label: covered > 0 ? "Over" : "This invoice", value: over, tone: "held" },
  ];
  return (
    <div className="space-y-2.5 px-4 pb-4">
      {rows.map(({ name, parts, empty }) => <BarRow key={name} name={name} empty={empty} total={total} parts={parts.map((part) => ({ ...part, label: write(part.value) }))} />)}
      <BarRow name="Billed" total={total} parts={billed.map((part) => labelled(part, total, write))} />
      <p className="text-ink-soft sm:pl-[7.5rem]">
        {billedBefore > 0 && `${write(billedBefore)} on earlier invoices. `}
        This invoice bills {write(thisInvoice)}, {over > 0 ? <b className="font-medium text-held">{write(over)} {words.over}</b> : words.covered}.
        {note && ` ${note}`}
      </p>
    </div>
  );
}

/** A part too narrow for words stays empty. The sentence under the bars gives its number. */
function labelled(part: BarPart, total: number, write: (value: number) => string): BarPart {
  const share = part.value / total;
  return { ...part, label: share < 0.14 ? "" : part.label, text: share < 0.3 ? undefined : write(part.value) };
}

/** An order with several lines is easier to read as a table. */
function GoodsTable({ lines }: { lines: OrderStripLine[] }) {
  return (
    <Table label="Ordered, received and billed for each line of the order" className="max-md:border-t max-md:border-rule"
      head={<><Th>Order line</Th><Th number>Ordered</Th><Th number>Received</Th><Th number>Billed before</Th><Th number>This invoice</Th></>}>
      {lines.map((line) => (
        <Row key={line.lineNo}>
          <Td wide className="font-medium">{line.description}</Td>
          <Td number wide label="Ordered">{number(line.ordered)}</Td>
          <Td number wide label="Received">{number(line.accepted)}</Td>
          <Td number wide label="Billed before">{number(line.billedBefore)}</Td>
          <Td number wide label="This invoice">{number(line.thisInvoice)}</Td>
        </Row>
      ))}
    </Table>
  );
}
