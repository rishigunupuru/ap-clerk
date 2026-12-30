"use client";
/** A delivery that covers some of the open invoices, but not all of them. AP Clerk never guesses: the receiver says which one it was for. */
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { DecisionCard } from "@/components/ui/card";
import { RadioCards } from "@/components/ui/field";
import type { OrderView, RunDetail } from "@/lib/views";
import type { AnswerFn } from "./use-answers";
import { amountOf, personInWords, sum } from "./words";

interface WhichInvoiceProps {
  order: OrderView;
  /** The invoices with this question. Any of them may be the right one. */
  runs: RunDetail[];
  isSending: boolean;
  onAnswer: AnswerFn;
}

export function WhichInvoice({ order, runs, isSending, onAnswer }: WhichInvoiceProps) {
  const [value, setValue] = useState<string | null>(null);

  const options = runs.flatMap((run) => (run.decision?.question?.choices ?? []).flatMap(({ action }) => {
    if (action.type !== "assign_delivery" || !action.grn) return [];
    const quantity = sum(run.decision!.ledger.billed.map(({ qty }) => qty));
    return [{ value: `${run.id} ${action.grn}`, label: run.reading?.invoiceNumber.value ?? "No number", note: `${amountOf(quantity, order.lines)}, with delivery ${action.grn}`, run, action }];
  }));
  const chosen = options.find((option) => option.value === value);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (chosen) onAnswer(chosen.run, chosen.action);
  }

  return (
    <DecisionCard tone="review" icon="question" strip={`One question for ${personInWords(order.receiver)}`} title="Which invoice did the delivery come with?">
      <p className="mt-1 text-ink-soft">{runs[0].sentence} AP Clerk doesn&apos;t guess. The supplier&apos;s challan or the driver can tell you.</p>
      <form onSubmit={submit} className="mt-4 grid gap-3">
        <RadioCards legend="It came with" choices={options} value={value} onChange={setValue} disabled={isSending} />
        <Button type="submit" tone="primary" size="large" disabled={!chosen} loading={isSending}>Record the answer</Button>
      </form>
      <p className="mt-2 text-xs text-ink-faint">You are standing in for {order.receiver.name}. The other invoices wait for the rest of the goods.</p>
    </DecisionCard>
  );
}
