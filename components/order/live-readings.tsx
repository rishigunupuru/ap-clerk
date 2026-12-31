"use client";
/** Several invoices read at the same time, side by side. Each column follows its own invoice through the seven steps. */
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Icon, type IconName } from "@/components/icons";
import { DecisionCard } from "@/components/ui/card";
import { StatusPill, statusOf } from "@/components/ui/status-pill";
import { Seconds } from "@/components/ui/step-tracker";
import { SHORT_NAMES } from "@/components/ui/steps";
import { TONES, type Tone } from "@/components/ui/tones";
import { formatSeconds } from "@/lib/client/format";
import { getLiveRun, onLiveChange } from "@/lib/client/live-runs";
import type { StartedRun } from "@/lib/client/use-order";
import type { Outcome, StageKey, StageStatus } from "@/lib/types";
import type { OrderView, StepView } from "@/lib/views";
import { byNumber, capitalised, inWords, type OrderInvoice } from "./words";

export function LiveReadings({ order, started }: { order: OrderView | null; started: StartedRun[] }) {
  const listed = byNumber(order?.invoices ?? []);
  // After a reload this browser no longer follows the invoices live, so the ones the server is still working on are shown.
  const columns = started.length > 0
    ? started.toSorted((a, b) => a.fileName.localeCompare(b.fileName)).map((run) => ({ id: run.runId, name: run.fileName, result: run.result, invoice: listed.find(({ id }) => id === run.runId) }))
    : listed.filter(({ state }) => state === "running").map((invoice) => ({ id: invoice.id, name: invoice.invoiceNumber ?? "New invoice", result: null, invoice }));

  const n = columns.length;
  const title = n === 0 ? "Sending the invoices" : n === 1 ? "Claude is reading 1 invoice" : `Claude is reading ${inWords(n)} invoices at the same time`;
  return (
    <DecisionCard tone="accent" icon="working" strip={n > 1 ? `${capitalised(inWords(n))} invoices for one order` : "Reading an invoice"} stripEnd="No one is needed yet" title={title}>
      <p className="mt-1 text-ink-soft">Claude only reads. Fixed rules then compare each invoice with the order, the delivery and the bank account in our records.</p>
      <ul className="mt-4 grid gap-3 md:grid-cols-3">
        {columns.map((column) => <Reading key={column.id} {...column} />)}
      </ul>
    </DecisionCard>
  );
}

interface ReadingProps {
  id: string;
  name: string;
  result: StartedRun["result"];
  invoice: OrderInvoice | undefined;
}

function Reading({ id, name, result, invoice }: ReadingProps) {
  const live = useSyncExternalStore(onLiveChange, () => getLiveRun(id), () => undefined);
  const steps: Step[] = live
    ? live.stages.map((stage) => ({ ...stage, status: STATUS_OF[stage.status], since: live.startedAt[stage.key] }))
    : invoice?.steps ?? [];
  const status = result ? statusOf(result.state, result.outcome) : "running";
  const now = steps.find((step) => step.status === "attention") ?? steps.findLast((step) => step.status !== "waiting") ?? steps[0];

  return (
    <li className="min-w-0 rounded-md border border-rule">
      <div className="flex items-center justify-between gap-2 border-b border-rule px-3 py-2">
        <p className="flex min-w-0 items-center gap-2 font-medium"><Icon name="file" size={14} className="text-ink-faint" /><span className="truncate">{invoice?.invoiceNumber ?? name}</span></p>
        <span role="status"><StatusPill kind={status} /></span>
      </div>
      <ol className="px-3 py-1.5 max-md:hidden">{steps.map((step) => <StepLine key={step.key} step={step} outcome={result?.outcome ?? null} />)}</ol>
      {/* On a phone only the current step is shown, so all invoices fit on the screen. */}
      {now && <ol className="px-3 py-1.5 md:hidden"><StepLine step={now} outcome={result?.outcome ?? null} /></ol>}
      {result?.state === "could_not_finish" && (
        <p className="border-t border-rule px-3 py-2 text-ink-soft">{result.sentence} <Link href={`/runs/${id}`} className="font-medium text-accent underline-offset-3 hover:underline">Open it to try again</Link></p>
      )}
    </li>
  );
}

type Step = StepView & { ms?: number | null; since?: number };

const STATUS_OF: Record<StageStatus, StepView["status"]> = {
  waiting: "waiting", running: "running", done: "passed", attention: "attention", error: "failed", skipped: "not_needed",
};

const LOOKS: Record<StepView["status"], { icon: IconName; tone: Tone | null; note: string }> = {
  passed: { icon: "check-circle", tone: "approved", note: "Done" },
  attention: { icon: "alert", tone: "held", note: "Problem found" },
  running: { icon: "working", tone: "accent", note: "Running" },
  failed: { icon: "warning", tone: "problem", note: "Could not finish" },
  waiting: { icon: "waiting", tone: null, note: "Waiting" },
  not_needed: { icon: "dash", tone: null, note: "Not needed" },
};

function StepLine({ step, outcome }: { step: Step; outcome: Outcome | null }) {
  // An invoice that waits for a person hasn't been decided yet.
  const waitsForPerson = step.key === "decide" && (outcome === "held" || outcome === "needs_review");
  const { icon, tone, note } = LOOKS[waitsForPerson ? "waiting" : step.status];
  return (
    <li className="flex items-center gap-2 py-1">
      <Icon name={icon} size={14} className={tone ? TONES[tone].mark : "text-ink-ghost"} />
      <span className={`min-w-0 truncate ${tone ? "" : "text-ink-faint"}`}>{SHORT_NAMES[step.key as StageKey] ?? step.name}</span>
      <span className={`ml-auto shrink-0 text-xs tabular-nums ${tone === "held" ? "text-held" : "text-ink-faint"}`}>
        {waitsForPerson ? "Waiting for a person" : step.status === "running" && step.since ? <Seconds since={step.since} /> : step.status === "passed" && step.ms != null ? capitalised(formatSeconds(step.ms)) : note}
      </span>
    </li>
  );
}
