/** The invoices on this order, and what each one waits for. */
import { Card, CardHeader } from "@/components/ui/card";
import { PersonName } from "@/components/ui/avatar";
import { Money } from "@/components/ui/money";
import { StatusPill, statusOf } from "@/components/ui/status-pill";
import { StepBar } from "@/components/ui/step-bar";
import { stepLabel } from "@/components/ui/steps";
import { EmptyRow, Row, RowLink, Table, Td, Th } from "@/components/ui/table";
import { Words } from "@/components/words";
import { formatDate } from "@/lib/client/format";
import { formatRupees } from "@/lib/money";
import { number } from "@/lib/rules/words";
import type { OrderView, RunListItem } from "@/lib/views";
import { byNumber, capitalised, invoicesInWords, isWaiting, quantityOf, sum, unitName, type OrderInvoice } from "./words";

export function InvoicesCard({ order }: { order: OrderView }) {
  const { toConfirm } = order;
  const invoices = byNumber(order.invoices);
  const total = sum(invoices.map((invoice) => invoice.total ?? 0));
  const isGoods = order.kind === "goods";
  return (
    <Card aria-label="Invoices on this order" className="overflow-hidden">
      <CardHeader title="Invoices on this order" end={invoices.length > 0 ? `${invoicesInWords(invoices.length)}, ${formatRupees(total)} with tax` : toConfirm.length > 0 && `${invoicesInWords(toConfirm.length)} to confirm`} />
      <Table label="Invoices on this order"
        head={<><Th>Invoice</Th>{isGoods && <Th number>{capitalised(unitName(order.lines))}</Th>}<Th number>Amount</Th><Th className="md:pl-6">What happened</Th><Th>Waiting for</Th><Th>Status and steps</Th></>}>
        {invoices.map((invoice) => <InvoiceRow key={invoice.id} invoice={invoice} isGoods={isGoods} />)}
        {toConfirm.map((invoice) => <InvoiceRow key={invoice.id} invoice={invoice} isGoods={isGoods} />)}
        {invoices.length + toConfirm.length === 0 && <EmptyRow columns={isGoods ? 6 : 5}>No invoice has come in for this order yet.</EmptyRow>}
      </Table>
    </Card>
  );
}

/** `billed` is missing while nobody knows yet that the invoice is for this order. */
function InvoiceRow({ invoice, isGoods }: { invoice: RunListItem & Partial<Pick<OrderInvoice, "billed">>; isGoods: boolean }) {
  const { billed, id, invoiceNumber, invoiceDate, total, state, outcome, short, waitingFor, isHistory, steps, stoppedAt } = invoice;
  const otherProblem = isWaiting(invoice) && steps.find((step, i) => step.status === "attention" && i + 1 !== stoppedAt);
  return (
    <Row>
      <Td className="whitespace-nowrap">
        {/* Sample history was never run here, so it has no page to open. */}
        {isHistory ? <span className="font-medium">{invoiceNumber}</span> : <RowLink href={`/runs/${id}`}>{invoiceNumber ?? "No number"}</RowLink>}
        {invoiceDate && <span className="block text-xs text-ink-faint">{formatDate(invoiceDate)}</span>}
      </Td>
      {isGoods && <Td number className="max-md:hidden">{billed ? number(quantityOf({ billed })) : <span className="text-ink-faint">Not known</span>}</Td>}
      <Td number className="font-medium"><Money paise={total} /></Td>
      <Td wide className="text-ink-soft md:pl-6">
        <Words>{short}</Words>
        {otherProblem && <span className="block text-xs text-ink-faint">Also a problem at {stepLabel(steps, steps.indexOf(otherProblem) + 1).toLowerCase()}</span>}
      </Td>
      <Td className="max-md:order-2 max-md:self-center max-md:text-right"><PersonName person={waitingFor} /></Td>
      <Td className="max-md:order-1">
        <StatusPill kind={statusOf(state, outcome)} />
        <span className="mt-1.5 block"><StepBar run={invoice} /></span>
      </Td>
    </Row>
  );
}
