"use client";
/** The month-end accrual: goods and work we have accepted, but whose invoices aren't approved yet. Finance reviews it before booking anything. */
import { PageHeader } from "@/components/shell/page-header";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { KeyFigures } from "@/components/ui/key-figures";
import { KeyValues } from "@/components/ui/key-values";
import { Money } from "@/components/ui/money";
import { StatusPill } from "@/components/ui/status-pill";
import { LoadingRows, Table, Th } from "@/components/ui/table";
import { downloadCsv } from "@/lib/client/csv";
import { count, formatDate } from "@/lib/client/format";
import { useLoad } from "@/lib/client/use-load";
import { monthName } from "@/lib/rules/words";
import type { MonthEndView } from "@/lib/views";
import { csvRows } from "./csv-rows";
import { JournalCard } from "./journal-card";
import { LinesCard } from "./lines-card";

export function MonthEndScreen() {
  const { data: view, problem, reload } = useLoad<MonthEndView>("/api/month-end");
  const isEmpty = view?.rows.length === 0;
  return (
    <>
      <PageHeader title="Month-end" status={view && !isEmpty && <StatusPill kind="needs_review" label="Draft for finance to review" />}
        actions={<Button tone="primary" icon="download" disabled={!view || isEmpty} onClick={() => view && downloadCsv(`month-end-draft-${view.postingDate}.csv`, csvRows(view))}>Download as CSV</Button>}>
        Goods and work we received by {view ? formatDate(view.postingDate) : "the end of the month"} that aren&apos;t on an approved invoice yet.
        For the first 10 days of a month, this page stays on the month just ended, so there is time to close it.
      </PageHeader>
      {problem ? <Card><ErrorState message={problem.message} onRetry={reload} /></Card>
        : isEmpty ? (
          <Card>
            <EmptyState icon="calendar" title="Nothing to accrue" action={<ButtonLink href="/invoices">See all invoices</ButtonLink>}>
              Everything received by {formatDate(view.postingDate)} is already approved for payment.
            </EmptyState>
          </Card>
        ) : <Draft view={view} />}
    </>
  );
}

/** Null while it loads. */
function Draft({ view }: { view: MonthEndView | null }) {
  const stuck = view && sumOf(view.rows.filter((row) => row.hasOpenInvoice));
  const late = view && sumOf(view.rows.filter((row) => !row.hasOpenInvoice));
  return (
    <>
      <KeyFigures figures={[
        { label: "Total to accrue", value: view && <Money paise={view.total} />, note: view && `${count(view.rows.length, "line")} for ${monthName(view.period)}, before tax` },
        { label: "Invoice is stuck", value: stuck && <Money paise={stuck.amount} />, note: stuck && `${count(stuck.lines, "line")} with an open question, before tax` },
        { label: "No open invoice", value: late && <Money paise={late.amount} />, note: late && `${count(late.lines, "line")} still to be billed` },
        { label: "Reverses on", value: view && formatDate(view.reversesOn), note: view && `Posting date ${formatDate(view.postingDate)}` },
      ]} />
      {!view && (
        <Card>
          <CardHeader title="Suggested journal entry" />
          <Table label="Loading the journal entry" head={<><Th>Account</Th><Th>Based on</Th><Th number>Debit</Th><Th number>Credit</Th></>}><LoadingRows columns={4} rows={6} /></Table>
        </Card>
      )}
      {view && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <JournalCard view={view} />
          <Card>
            <CardHeader title="About this entry" />
            <div className="px-4 pb-4">
              <KeyValues items={[
                { label: "Period", value: monthName(view.period) },
                { label: "Posting date", value: formatDate(view.postingDate) },
                { label: "Reverses on", value: formatDate(view.reversesOn) },
                { label: "Prepared by", value: `AP Clerk, ${formatDate(view.asOf)}` },
                { label: "Reviewed by", value: "Nobody yet" },
                { label: "Booked", value: "No" },
              ]} />
              <p className="mt-3 text-ink-soft">The cost belongs to {monthName(view.period)}, even when the invoice comes later. Reverse it next month, or the cost counts twice.</p>
              <p className="mt-2 text-ink-soft">If your ledger already books each receipt, leave out the goods lines.</p>
            </div>
          </Card>
          <div className="xl:col-span-2"><LinesCard view={view} /></div>
          <Card className="xl:col-span-2">
            <CardHeader title="Not included" />
            <ul className="grid list-disc gap-x-10 gap-y-1.5 pr-4 pb-4 pl-8 text-ink-soft marker:text-ink-ghost md:grid-cols-2">
              {view.notIncluded.map((text) => <li key={text}>{text}</li>)}
            </ul>
          </Card>
        </div>
      )}
    </>
  );
}

function sumOf(rows: MonthEndView["rows"]) {
  return { lines: rows.length, amount: rows.reduce((total, row) => total + row.amount, 0) };
}
