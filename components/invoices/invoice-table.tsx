/** A table of invoices, one row each. The overview shows five columns; the Invoices page adds the order, the time and the cost. */
import Link from "next/link";
import { PersonName } from "@/components/ui/avatar";
import { Money } from "@/components/ui/money";
import { StatusPill, statusOf } from "@/components/ui/status-pill";
import { StepBar } from "@/components/ui/step-bar";
import { stepLabel } from "@/components/ui/steps";
import { LoadingRows, Row, RowLink, Table, Td, Th } from "@/components/ui/table";
import { Words } from "@/components/words";
import { formatCost, formatDate, formatSeconds, formatTime, shortName } from "@/lib/client/format";
import type { RunListItem } from "@/lib/views";
import { SortHeading, type Sorting } from "./sort-heading";

interface InvoiceTableProps {
  /** Null while they load. */
  runs: RunListItem[] | null;
  /** Only for the Invoices page: clickable headings, and the extra columns that a wide screen has room for. */
  sorting?: Sorting;
}

export function InvoiceTable({ runs, sorting }: InvoiceTableProps) {
  return (
    <Table label="Invoices" className="md:table-fixed" head={
      <>
        <Th className="w-49">Supplier and invoice</Th>
        {sorting && <SortHeading {...sorting} label="Date and order" high="date_new" low="date_old" className="w-30 max-xl:hidden" />}
        {sorting ? <SortHeading {...sorting} label="Amount" high="amount_high" low="amount_low" number className="w-22" /> : <Th number className="w-22">Amount</Th>}
        <Th className="md:pl-5">What happened</Th>
        <Th className="w-21">Waiting for</Th>
        {sorting && <Th number className="w-36 max-xl:hidden">Time and cost</Th>}
        <Th className={sorting ? "w-36 xl:w-42 xl:pl-6" : "w-36"}>Status and steps</Th>
      </>
    }>
      {runs ? runs.map((run) => <InvoiceRow key={run.id} run={run} isFull={sorting !== undefined} />) : <LoadingRows columns={5} rows={9} />}
    </Table>
  );
}

function InvoiceRow({ run, isFull }: { run: RunListItem; isFull: boolean }) {
  const isRunning = run.state === "running";
  const number = run.invoiceNumber ?? (isRunning ? "Not read yet" : "No number");
  const date = run.invoiceDate && formatDate(run.invoiceDate);
  const work = run.finishedInMs !== null && { time: formatSeconds(run.finishedInMs), cost: run.costMicroUsd === 0 ? "$0" : formatCost(run.costMicroUsd) };
  const startedAt = `Run ${formatTime(run.createdAt)}`;
  return (
    <Row>
      <Td className="wrap-anywhere max-md:order-1">
        <Supplier run={run} />
        <span className="block text-xs/4.5 text-ink-faint"><bdi>{number}</bdi>{date && <span className={isFull ? "xl:hidden" : ""}>, {date}</span>}</span>
      </Td>
      {isFull && (
        <Td className="wrap-anywhere max-xl:hidden!">
          <span className="whitespace-nowrap">{date ?? "No date"}</span>
          <span className="block text-xs/4.5 text-ink-faint">
            {run.poNumber ? <Link href={`/orders/${run.poNumber}`} className="relative z-10 underline decoration-rule-strong underline-offset-2 hover:decoration-ink">{run.poNumber}</Link> : "No PO number"}
          </span>
        </Td>
      )}
      <Td number className="font-medium max-md:order-2">{(run.total !== null || !isRunning) && <Money paise={run.total} />}</Td>
      <Td wide className="wrap-anywhere text-ink-soft max-md:order-3 md:pl-5">
        <Words>{run.isHistory ? `Approved for payment on ${formatDate(run.createdAt.slice(0, 10))}.` : run.short}</Words>
        <span className="block text-xs/4.5 text-ink-faint">{progressOf(run)}</span>
        {isFull && !run.isHistory && <span className="block text-xs/4.5 text-ink-faint xl:hidden">{startedAt}{work && `. Took ${work.time}, cost ${work.cost}`}</span>}
      </Td>
      <Td className="max-md:order-5 max-md:justify-self-end"><span className="sr-only md:hidden">Waiting for: </span><PersonName person={run.waitingFor} /></Td>
      {isFull && (
        <Td number className="first-letter:uppercase max-xl:hidden!">
          {work ? `${work.time}, ${work.cost}` : <span className="text-ink-faint">{isRunning ? "Running" : run.isHistory ? "Not run here" : "Not finished"}</span>}
          {!run.isHistory && <span className="block text-xs/4.5 text-ink-faint">{startedAt}</span>}
        </Td>
      )}
      <Td className={`max-md:order-4 ${isFull ? "xl:pl-6" : ""}`}>
        <span className="grid justify-items-start gap-1.5"><StatusPill kind={statusOf(run.state, run.outcome)} /><StepBar run={run} /></span>
      </Td>
    </Row>
  );
}

/** Sample history was never run here, so it has no page to open. */
function Supplier({ run }: { run: RunListItem }) {
  const name = run.vendorName ? <bdi>{shortName(run.vendorName)}</bdi> : run.state === "running" ? "New invoice" : "Supplier not known";
  return run.isHistory ? <span className="font-medium">{name}</span> : <RowLink href={`/runs/${run.id}`}>{name}</RowLink>;
}

/** The small line under what happened: where the invoice stopped, or how far it is. */
function progressOf(run: RunListItem): string | null {
  if (run.isHistory) return "Before this demo began";
  if (run.outcome === "approved") return "All 7 steps passed";
  const number = run.stoppedAt ?? run.steps.findIndex((step) => step.status === "running") + 1;
  return number > 0 ? stepLabel(run.steps, number) : null;
}
