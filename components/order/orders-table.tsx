/** The rows of the order list. Two thin bars per order show how much arrived and how much is approved for payment. */
import { Money } from "@/components/ui/money";
import { StatusPill } from "@/components/ui/status-pill";
import { EmptyRow, LoadingRows, Row, RowLink, Table, Td, Th } from "@/components/ui/table";
import { Words } from "@/components/words";
import { shortName } from "@/lib/client/format";
import { formatRupees } from "@/lib/money";
import { list, number } from "@/lib/rules/words";
import type { OrderListItem } from "@/lib/views";
import { sum } from "./words";

export function OrdersTable({ orders }: { orders: OrderListItem[] | null }) {
  return (
    <Table label="Purchase orders" head={<><Th>Order</Th><Th className="max-xl:hidden">Supplier</Th><Th number>Before tax</Th><Th className="lg:pl-6">Received</Th><Th className="lg:pl-4">Approved for payment</Th><Th className="lg:pl-4">Invoices waiting</Th></>}>
      {!orders && <LoadingRows columns={6} rows={8} />}
      {orders?.length === 0 && <EmptyRow columns={6}>No orders match.</EmptyRow>}
      {orders?.map((order) => <OrderRow key={order.number} order={order} />)}
    </Table>
  );
}

function OrderRow({ order }: { order: OrderListItem }) {
  const { kind, unit, ordered, received, billed } = order;
  const isGoods = kind === "goods";
  return (
    <Row>
      <Td>
        <RowLink href={`/orders/${order.number}`}>{order.number}</RowLink>
        <span className="block text-ink-soft">{order.title}{order.status === "closed" && ", closed"}</span>
        <span className="block text-xs text-ink-faint xl:hidden">{shortName(order.vendorName)}</span>
      </Td>
      <Td className="max-xl:hidden!">{shortName(order.vendorName)}</Td>
      <Td number className="font-medium"><Money paise={order.value} /></Td>
      <Td className="max-md:order-2 max-md:mt-1.5 lg:pl-6">
        <Progress value={received} of={ordered} colour="bg-chart" text={isGoods ? `${number(received)} of ${number(ordered)} ${unit}` : `${formatRupees(received)} confirmed`} phoneLabel="Received" />
      </Td>
      <Td className="max-md:order-3 max-md:mt-1.5 max-md:w-28 lg:pl-4">
        <Progress value={billed} of={ordered} colour="bg-approved-dot" text={isGoods ? `${number(billed)} of ${number(ordered)}` : formatRupees(billed)} phoneLabel="Approved" />
      </Td>
      <Td wide className={`max-md:order-4 max-md:mt-1.5 lg:pl-4 ${order.openInvoices.length === 0 ? "max-md:hidden" : ""}`}><Waiting invoices={order.openInvoices} /></Td>
    </Row>
  );
}

interface ProgressProps {
  value: number;
  of: number;
  colour: string;
  text: string;
  /** Phones have no column headings. */
  phoneLabel: string;
}

function Progress({ value, of, colour, text, phoneLabel }: ProgressProps) {
  return (
    <div className="md:max-w-44">
      <p className="whitespace-nowrap tabular-nums"><span className="block text-xs text-ink-faint md:hidden">{phoneLabel}</span>{text}</p>
      <div aria-hidden="true" className="mt-1.5 h-1 rounded-sm bg-rule">
        <div className={`h-full rounded-sm ${colour}`} style={{ width: `${Math.min(100, (value / of) * 100)}%` }} />
      </div>
    </div>
  );
}

/** What waits on this order: how many invoices, for how much, and their numbers. */
function Waiting({ invoices }: { invoices: OrderListItem["openInvoices"] }) {
  if (invoices.length === 0) return <span className="text-ink-faint">None</span>;
  const isHeld = invoices.some(({ outcome }) => outcome === "held");
  return (
    <>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <StatusPill kind={isHeld ? "held" : "needs_review"} label={`${invoices.length} ${waitingWord(invoices)}`} />
        <Money paise={sum(invoices.map(({ total }) => total ?? 0))} className="font-medium" />
      </span>
      <span className="mt-1 block text-xs text-ink-faint"><Words>{list(invoices.map(({ invoiceNumber }) => invoiceNumber ?? "No number").toSorted())}</Words></span>
    </>
  );
}

function waitingWord(invoices: OrderListItem["openInvoices"]): string {
  if (invoices.every(({ outcome }) => outcome === "held")) return "held";
  if (invoices.every(({ isConfirmed }) => !isConfirmed)) return "to confirm";
  return invoices.every(({ outcome }) => outcome === "needs_review") ? "to review" : "waiting";
}
