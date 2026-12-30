"use client";
/** Every invoice so far, with two filters. On a phone the smaller columns move under the invoice number. */
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/button";
import { TextField } from "@/components/field";
import { Money } from "@/components/money";
import { Panel } from "@/components/panel";
import { STATUS, Status, statusOf, type StatusKind } from "@/components/status";
import { Table, Td, Th } from "@/components/table";
import { cleanNumber } from "@/lib/text";
import { count, formatCost, formatDate, formatSeconds, formatTime } from "@/lib/client/format";
import type { RunListItem } from "@/lib/views";

export function PastRuns({ runs }: { runs: RunListItem[] }) {
  const [status, setStatus] = useState<StatusKind | null>(null);
  const [search, setSearch] = useState("");

  const kindOf = (run: RunListItem) => statusOf(run.state, run.outcome);
  const kinds = (Object.keys(STATUS) as StatusKind[]).filter((kind) => runs.some((run) => kindOf(run) === kind));
  const shown = runs.filter((run) => (status === null || kindOf(run) === status) && contains(run, search));

  return (
    <Panel title="Past runs" aside={shown.length === runs.length ? count(runs.length, "invoice") : `${shown.length} of ${count(runs.length, "invoice")}`}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
          <Filter isOn={status === null} onClick={() => setStatus(null)}>All</Filter>
          {kinds.map((kind) => <Filter key={kind} isOn={status === kind} onClick={() => setStatus(kind)}>{STATUS[kind].word}</Filter>)}
        </div>
        <div className="w-full sm:w-72">
          <TextField label="Find a supplier, invoice or order" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
      </div>
      {shown.length === 0 ? (
        <div className="flex flex-wrap items-center gap-4 border-y border-rule py-6 text-sm text-ink-soft">
          No invoice matches these filters.
          <Button onClick={() => { setStatus(null); setSearch(""); }}>Show all invoices</Button>
        </div>
      ) : (
        <Table label="Past runs">
          <thead>
            <tr>
              <Th>Invoice</Th><Th className="hidden md:table-cell">Order</Th><Th className="hidden md:table-cell">Status</Th><Th className="hidden md:table-cell">When</Th>
              <Th number className="hidden md:table-cell">Time taken</Th><Th number className="hidden md:table-cell">AI cost</Th><Th number>Total</Th>
            </tr>
          </thead>
          <tbody>{shown.map((run) => <RunRow key={run.id} run={run} />)}</tbody>
        </Table>
      )}
    </Panel>
  );
}

function RunRow({ run }: { run: RunListItem }) {
  const name = run.invoiceNumber ?? "No number";
  const time = run.finishedInMs === null ? "None" : formatSeconds(run.finishedInMs);
  const cost = run.costMicroUsd === 0 ? "None" : formatCost(run.costMicroUsd);
  // Only the day is known for sample history.
  const when = run.isHistory ? formatDate(run.createdAt.slice(0, 10)) : formatTime(run.createdAt);
  const status = <Status kind={statusOf(run.state, run.outcome)} />;
  return (
    <tr>
      <Td>
        {/* Sample history was never run here, so it has no page to open. */}
        {run.isHistory ? <span className="font-medium">{name}</span> : <Link href={`/runs/${run.id}`} className="font-medium text-accent underline underline-offset-4">{name}</Link>}
        <span className="block text-ink-soft">{run.vendorName ?? "Supplier not known"}</span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft md:hidden">
          {status} {when} <span>{run.isHistory ? "Sample history" : run.finishedInMs !== null && `Took ${time}, ${run.costMicroUsd === 0 ? "no AI cost" : `AI cost ${cost}`}`}</span>
        </span>
      </Td>
      <Td className="hidden md:table-cell">
        {run.poNumber ? <Link href={`/orders/${run.poNumber}`} className="underline decoration-rule-strong underline-offset-4 hover:decoration-ink">{run.poNumber}</Link> : <span className="text-ink-faint">None</span>}
      </Td>
      <Td className="hidden md:table-cell">{status}</Td>
      <Td className="hidden whitespace-nowrap tabular-nums text-ink-soft md:table-cell">{when}</Td>
      {run.isHistory
        ? <Td colSpan={2} className="hidden text-right text-ink-soft md:table-cell">Sample history</Td>
        : <><Td number className="hidden md:table-cell">{time}</Td><Td number className="hidden md:table-cell">{cost}</Td></>}
      <Td number><Money paise={run.total} /></Td>
    </tr>
  );
}

function Filter({ isOn, onClick, children }: { isOn: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={isOn} onClick={onClick}
      className={`min-h-8 rounded border px-2.5 text-sm ${isOn ? "border-accent bg-accent-wash font-medium text-accent-deep" : "border-rule-strong bg-sheet hover:border-ink"}`}>
      {children}
    </button>
  );
}

/** Spaces and dashes don't matter: "inv1987" finds "INV-1987". */
function contains(run: RunListItem, search: string): boolean {
  return [run.vendorName, run.invoiceNumber, run.poNumber].some((text) => cleanNumber(text).includes(cleanNumber(search)));
}
