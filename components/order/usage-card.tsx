/** Ordered, received and billed for an order of one item, drawn on the same scale so a gap is easy to see. */
import { BarRow, type BarPart } from "@/components/ui/bar-row";
import { Card, CardHeader } from "@/components/ui/card";
import { STATUS } from "@/components/ui/status-pill";
import { list, number } from "@/lib/rules/words";
import type { OrderView } from "@/lib/views";
import { amountOf, byNumber, inWords, invoicesInWords, isActive, quantityOf, sum, unitName } from "./words";

export function UsageCard({ order }: { order: OrderView }) {
  const [line] = order.lines;
  const invoices = byNumber(order.invoices).filter((invoice) => isActive(invoice) && quantityOf(invoice) > 0);
  const billed = sum(invoices.map(quantityOf));
  const challans = order.receipts.flatMap(({ challanNo }) => challanNo ?? []);
  const hasAllChallans = challans.length > 0 && challans.length === order.receipts.length;
  const total = Math.max(line.qty, line.accepted + line.rejected, billed);

  const received: BarPart[] = [
    { key: "accepted", label: number(line.accepted), value: line.accepted, tone: "accent" },
    { key: "rejected", label: `${number(line.rejected)} rejected`, value: line.rejected },
  ];
  const bills = invoices.map((invoice): BarPart => ({
    key: invoice.id, label: invoice.invoiceNumber ?? "No number", text: amountOf(quantityOf(invoice), order.lines), value: quantityOf(invoice),
    tone: STATUS[invoice.outcome ?? "running"].tone,
  }));
  const isAllUsed = line.accepted > 0 && billed === line.accepted;

  return (
    <Card>
      <CardHeader title={isAllUsed ? `How the ${amountOf(line.accepted, order.lines)} were used` : "Ordered, received and billed"} end={comparison(line.accepted, billed, order)} />
      <div className="grid gap-2.5 px-4 pb-4">
        <BarRow name="Ordered" note={order.number} total={total} parts={[{ key: "ordered", label: number(line.qty), value: line.qty }]} />
        <BarRow name="Received" note={hasAllChallans ? list(challans) : inDeliveries(order.receipts.length)} total={total} parts={received} empty="None yet" />
        <BarRow name="Billed" note={invoices.length > 0 ? invoicesInWords(invoices.length) : undefined} total={total} parts={bills} empty="No open or approved invoice" />
        <Axis total={total} />
      </div>
    </Card>
  );
}

function inDeliveries(n: number): string | undefined {
  return n === 0 ? undefined : `In ${inWords(n)} ${n === 1 ? "delivery" : "deliveries"}`;
}

/** The one thing to read off the bars. */
function comparison(received: number, billed: number, { lines }: OrderView): string {
  if (billed === 0) return received === 0 ? "Nothing has arrived or been billed" : "Received, not billed yet";
  if (billed === received) return `Every ${unitName(lines, 1)} is matched to one invoice`;
  if (billed > received) return `${amountOf(billed - received, lines)} billed but not received`;
  return `${amountOf(received - billed, lines)} received but not billed`;
}

/** Quarters where they are whole numbers, otherwise halves, otherwise only the two ends. */
function Axis({ total }: { total: number }) {
  const parts = total % 4 === 0 ? 4 : total % 2 === 0 ? 2 : 1;
  const ticks = Array.from({ length: parts + 1 }, (_, i) => (total / parts) * i);
  return (
    <div aria-hidden="true" className="flex justify-between border-t border-rule-strong pt-1 text-2xs text-ink-faint tabular-nums sm:ml-30">
      {ticks.map((tick) => <span key={tick}>{number(tick)}</span>)}
    </div>
  );
}
