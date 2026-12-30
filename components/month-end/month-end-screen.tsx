"use client";
/** The month-end list: what we have accepted but not yet approved for payment. Finance reviews it before booking anything. */
import Link from "next/link";
import { Button, ButtonLink } from "@/components/button";
import { Money } from "@/components/money";
import { Empty, Loading, Problem } from "@/components/notice";
import { Panel } from "@/components/panel";
import { Table, Td, Th } from "@/components/table";
import { Words } from "@/components/words";
import { downloadCsv, type CsvRow } from "@/lib/client/csv";
import { count, formatDate } from "@/lib/client/format";
import { useLoad } from "@/lib/client/use-load";
import type { MonthEndView } from "@/lib/views";

const LINK = "underline decoration-rule-strong underline-offset-4 hover:decoration-ink";

export function MonthEndScreen() {
  const { data: view, problem, reload } = useLoad<MonthEndView>("/api/month-end");
  if (problem) return <Problem message={problem.message} onRetry={reload} />;
  if (!view) return <Loading what="the month-end list" />;
  if (view.rows.length === 0) {
    return (
      <Empty title="Nothing to list">
        <p className="mb-4">Everything received by {formatDate(view.asOf)} is already approved for payment.</p>
        <ButtonLink href="/invoices">See all invoices</ButtonLink>
      </Empty>
    );
  }
  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-t border-ink pt-4">
        <div>
          <p className="text-sm text-ink-soft">Total before tax, as of {formatDate(view.asOf)}</p>
          <p className="text-2xl font-semibold tracking-tight">{<Money paise={view.total} />}</p>
          <p className="mt-1 text-sm font-medium">Draft for finance to review. Nothing has been booked.</p>
        </div>
        <Button tone="main" onClick={() => downloadCsv(`month-end-draft-${view.asOf}.csv`, csvRows(view))}>Download as CSV</Button>
      </div>
      <Panel title="Received, not yet approved for payment" aside={count(view.rows.length, "line")}>
        <Rows view={view} />
      </Panel>
      <Panel title="Not in this list">
        <ul className="list-disc space-y-1 pl-5 text-sm marker:text-ink-faint">
          {view.notIncluded.map((text) => <li key={text}>{text}</li>)}
        </ul>
      </Panel>
    </div>
  );
}

/** On a phone the supplier, the quantity and the reason move under the order. */
function Rows({ view }: { view: MonthEndView }) {
  return (
    <Table label="Received, not yet approved for payment">
      <thead>
        <tr>
          <Th>Order</Th><Th className="hidden md:table-cell">What was received</Th><Th number className="hidden md:table-cell">Quantity</Th>
          <Th className="hidden md:table-cell md:pl-6">Why it isn&apos;t approved yet</Th><Th number>Amount</Th>
        </tr>
      </thead>
      <tbody>
        {view.rows.map((row) => {
          const why = <><Words>{row.why}</Words>{row.runId && <> <Link href={`/runs/${row.runId}`} className="text-accent underline underline-offset-4">Open the invoice</Link></>}</>;
          return (
            <tr key={`${row.poNumber} ${row.what}`}>
              <Td>
                <Link href={`/orders/${row.poNumber}`} className={`font-medium ${LINK}`}>{row.poNumber}</Link>
                <span className="block text-ink-soft">{row.vendorName}</span>
                <span className="mt-1.5 block md:hidden">{row.what}, {row.quantity}</span>
                <span className="block text-ink-soft md:hidden">{why}</span>
              </Td>
              <Td className="hidden md:table-cell">{row.what}</Td>
              <Td number className="hidden md:table-cell">{row.quantity}</Td>
              <Td className="hidden md:table-cell md:pl-6">{why}</Td>
              <Td number><Money paise={row.amount} /></Td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr>
          <Td className="font-medium">Total</Td>
          <Td colSpan={3} className="hidden md:table-cell" />
          <Td number className="font-medium"><Money paise={view.total} /></Td>
        </tr>
      </tfoot>
    </Table>
  );
}

function csvRows({ rows, total }: MonthEndView): CsvRow[] {
  return [
    ["Order", "Supplier", "What was received", "Quantity", "Amount before tax (INR)", "Why it isn't approved yet"],
    ...rows.map((row) => [row.poNumber, row.vendorName, row.what, row.quantity, row.amount / 100, row.why]),
    ["Total", "", "", "", total / 100, "Draft for finance to review"],
  ];
}
