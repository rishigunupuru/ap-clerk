"use client";
/** Picks what the right side of the order page asks for: say which invoice, settle a bank account, count a delivery, or nothing at all. */
import { useState } from "react";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatRupees } from "@/lib/money";
import { personFor } from "@/lib/people";
import type { RuleId } from "@/lib/types";
import type { OrderListItem, OrderView } from "@/lib/views";
import { AnswerResult } from "./answer-result";
import { BankQuestion } from "./bank-question";
import { DeliveryForm } from "./delivery-form";
import { NothingToDo } from "./nothing-to-do";
import { OtherQuestion } from "./other-question";
import type { useAnswers } from "./use-answers";
import type { useDelivery } from "./use-delivery";
import { WhichInvoice } from "./which-invoice";
import { amountOf, isWaiting, stillToCome, sum, type OrderInvoice } from "./words";

interface NextTaskProps {
  order: OrderView;
  toConfirm: OrderListItem["openInvoices"];
  delivery: ReturnType<typeof useDelivery>;
  answers: ReturnType<typeof useAnswers>;
}

export function NextTask({ order, toConfirm, delivery, answers }: NextTaskProps) {
  const { waiting, isSending, problem, closed, answeredId, answer } = answers;
  const [wantsForm, setWantsForm] = useState(false);

  const toCome = sum(order.lines.map(stillToCome));
  const canReceive = order.kind === "goods" && order.status === "open" && toCome > 0;
  // Until the first delivery, counting it is the only thing that helps. The other questions come after it.
  const comesFirst = canReceive && order.receipts.length === 0;

  const asking = (rule: RuleId) => (comesFirst ? [] : waiting.filter((run) => run.decision?.headline === rule));
  const unclear = asking("R9q");
  const bank = asking("R11");
  const isSettledHere = ({ headline }: OrderInvoice) => headline === "R9q" || headline === "R11" || (headline === "R9" && canReceive);
  const others = comesFirst ? [] : order.invoices.filter((invoice) => isWaiting(invoice) && !isSettledHere(invoice));

  const isFormOpen = canReceive && (wantsForm || delivery.isBack || (unclear.length === 0 && !delivery.saved));
  const heldAmount = sum(order.invoices.filter(isWaiting).map(({ total }) => total ?? 0));
  const isIdle = !canReceive && !closed && order.invoices.every((invoice) => !isWaiting(invoice)) && toConfirm.length === 0;

  return (
    <>
      {problem && <Banner kind="attention">{problem}</Banner>}
      {closed && <AnswerResult key={closed.result.run.id} {...closed} />}
      {unclear.length > 0 && <WhichInvoice key={unclear.map(({ attempts }) => attempts.length).join()} order={order} runs={unclear} isSending={isSending} onAnswer={answer} />}
      {bank.map((run) => <BankQuestion key={`${run.id} ${run.attempts.length}`} run={run} isStillHeld={delivery.saved !== null} isSending={isSending} takesFocus={answeredId === run.id} onAnswer={answer} />)}
      {others.map((invoice) => <OtherQuestion key={invoice.id} invoice={invoice} />)}
      {toConfirm.map(({ runId, invoiceNumber, outcome, total }) => (
        <OtherQuestion key={runId} invoice={{ id: runId, invoiceNumber, outcome, total, short: `No PO number is printed. Is this ${order.number}?`, waitingFor: personFor("ap_reviewer") }} />
      ))}
      {isFormOpen && <DeliveryForm order={order} delivery={delivery} waiting={heldAmount > 0 ? formatRupees(heldAmount) : null} takesFocus={wantsForm || delivery.isBack} />}
      {canReceive && !isFormOpen && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-ink-soft"><span className="font-medium text-ink">{amountOf(toCome, order.lines)}</span> still to come</p>
          <Button size="small" icon="package" onClick={() => setWantsForm(true)}>Record another delivery</Button>
        </Card>
      )}
      {isIdle && <NothingToDo order={order} />}
    </>
  );
}
