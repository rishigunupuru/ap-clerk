/** The top of the order page: what was ordered, what has arrived and what is still to come. */
import { Figures } from "@/components/figures";
import { Money } from "@/components/money";
import { Table, Td, Th } from "@/components/table";
import { formatRupees } from "@/lib/money";
import { countOf, number } from "@/lib/rules/words";
import type { OrderView } from "@/lib/views";

type Line = OrderView["lines"][number];

const stillToCome = (line: Line) => Math.max(0, line.qty - line.accepted);

export function OrderSummary({ order }: { order: OrderView }) {
  return (
    <div>
      <h1 className="text-xl font-semibold tracking-tight">{order.number}: {order.title}</h1>
      <p className="mt-1 text-ink-soft">{arrivalSentence(order)}{order.status === "closed" && " The order is closed."}</p>
      <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-3 text-sm">
        <Fact label="Supplier">{order.vendorName}</Fact>
        {order.kind === "goods" && <Fact label="Order value before tax"><Money paise={order.value} /></Fact>}
      </dl>
      <div className="mt-6 border-t border-ink pt-4">
        {order.kind === "service" ? <Service order={order} /> : order.lines.length === 1 ? <OneLine line={order.lines[0]} /> : <ManyLines lines={order.lines} />}
      </div>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-ink-soft">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

function arrivalSentence({ kind, lines }: OrderView): string {
  if (kind === "service") return "This order is for a service, so nothing is delivered. The buyer confirms each month's work on the invoice.";
  if (lines.every((line) => line.accepted === 0)) return "Nothing has arrived yet.";
  const missing = lines.filter((line) => stillToCome(line) > 0);
  if (missing.length === 0) return "Everything on this order has arrived.";
  return `Still to come: ${missing.map((line) => countOf(stillToCome(line), line)).join(", ")}.`;
}

/** Services have no goods to count, so the order is measured in rupees. */
function Service({ order: { value, approvedValue } }: { order: OrderView }) {
  const figure = (label: string, amount: number) => ({ label, value: amount, text: formatRupees(amount) });
  return (
    <Figures figures={[
      figure("Order value before tax", value),
      { ...figure("Approved for payment", approvedValue), isMain: true },
      figure("Left on the order", Math.max(0, value - approvedValue)),
    ]} />
  );
}

function OneLine({ line }: { line: Line }) {
  const figure = (label: string, value: number) => ({ label, value, text: number(value) });
  const notApproved = line.accepted - line.billedApproved;
  return (
    <>
      <p className="mb-3 flex flex-wrap justify-between gap-x-4 text-sm">
        <span className="font-medium">{line.description}</span>
        <span className="tabular-nums text-ink-soft">{formatRupees(line.unitPrice)} per {line.unit}, before tax</span>
      </p>
      <Figures figures={[
        figure("Ordered", line.qty),
        { ...figure("Received", line.accepted), isMain: true },
        figure("Still to come", stillToCome(line)),
        figure("Approved for payment", line.billedApproved),
      ]} />
      {(notApproved > 0 || line.rejected > 0) && (
        <p className="mt-3 text-sm text-ink-soft">
          {notApproved > 0 && `${countOf(notApproved, line)} received and not yet approved for payment. `}
          {line.rejected > 0 && `${countOf(line.rejected, line)} arrived but not accepted.`}
        </p>
      )}
    </>
  );
}

/** An order with several lines is easier to scan as a table. */
function ManyLines({ lines }: { lines: Line[] }) {
  return (
    <Table label="Ordered, received and still to come, for each line of the order">
      <thead>
        <tr><Th>Order line</Th><Th number>Ordered</Th><Th number>Received</Th><Th number>Still to come</Th><Th number>Approved</Th></tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <tr key={line.lineNo}>
            <Td>{line.description}</Td>
            <Td number>{number(line.qty)}</Td>
            <Td number>{number(line.accepted)}</Td>
            <Td number>{number(stillToCome(line))}</Td>
            <Td number>{number(line.billedApproved)}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
