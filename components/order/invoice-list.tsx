"use client";
/** The invoices on this order. Each one shows its own live progress while it is read, then its outcome. */
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Money } from "@/components/money";
import { Panel } from "@/components/panel";
import { Status, statusOf } from "@/components/status";
import { StepBar } from "@/components/step-bar";
import { Words } from "@/components/words";
import { getLiveRun, onLiveChange } from "@/lib/client/live-runs";
import type { StartedRun } from "@/lib/client/use-order";
import type { RunListItem } from "@/lib/views";

interface InvoiceListProps {
  invoices: RunListItem[];
  started: StartedRun[];
}

export function InvoiceList({ invoices, started }: InvoiceListProps) {
  const oldestFirst = invoices.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt) || (a.invoiceNumber ?? "").localeCompare(b.invoiceNumber ?? ""));
  const earlier = oldestFirst.filter((invoice) => !started.some((run) => run.runId === invoice.id));

  return (
    <Panel title="Invoices on this order">
      {invoices.length + started.length === 0 && <p className="text-sm text-ink-soft">No invoice has come in for this order yet.</p>}
      <ul className="divide-y divide-rule border-rule not-empty:border-y">
        {started.map((run) => <InvoiceRow key={run.runId} id={run.runId} started={run} invoice={invoices.find((invoice) => invoice.id === run.runId)} />)}
        {earlier.map((invoice) => <InvoiceRow key={invoice.id} id={invoice.id} invoice={invoice} />)}
      </ul>
    </Panel>
  );
}

function InvoiceRow({ id, started, invoice }: { id: string; started?: StartedRun; invoice?: RunListItem }) {
  const live = useSyncExternalStore(onLiveChange, () => getLiveRun(id), () => undefined);
  const result = invoice && invoice.state !== "running" ? invoice : started?.result;
  return (
    <li className="py-3.5">
      <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        <NumberOf id={id} name={invoice?.invoiceNumber ?? started?.fileName ?? "No number"} hasPage={!invoice?.isHistory} />
        <Status kind={result ? statusOf(result.state, result.outcome) : "working"} />
        {result && invoice && <Money paise={invoice.total} className="ml-auto text-sm font-medium" />}
      </div>
      {!result && live && <StepBar stages={live.stages} />}
      {result && <p className="text-sm text-ink-soft"><Words>{result.sentence}</Words></p>}
      {result && invoice?.waitingFor && (
        <p className="mt-0.5 text-sm text-ink-soft">Waiting for <span className="text-ink">{invoice.waitingFor.name}, {invoice.waitingFor.title}</span></p>
      )}
    </li>
  );
}

/** Sample history was never run here, so it has no page to open. */
function NumberOf({ id, name, hasPage }: { id: string; name: string; hasPage: boolean }) {
  if (!hasPage) return <span className="font-medium">{name}</span>;
  return <Link href={`/runs/${id}`} className="font-medium text-accent underline underline-offset-4">{name}</Link>;
}
