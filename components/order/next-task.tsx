"use client";
/** Picks what the right side of the order page asks for: say which invoice, settle a bank account, count a delivery, or nothing at all. */
import { useState } from "react";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatRupees } from "@/lib/money";
import type { RuleId } from "@/lib/types";
import type { OrderView } from "@/lib/views";
import { AnswerResult } from "./answer-result";
import { BankQuestion } from "./bank-question";
import { DeliveryForm } from "./delivery-form";
import { NothingToDo } from "./nothing-to-do";
import { OtherQuestion } from "./other-question";
import type { useAnswers } from "./use-answers";
import type { useDelivery } from "./use-delivery";
import { WhichInvoice } from "./which-invoice";
import { amountOf, byNumber, exampleOf, isWaiting, stillToCome, sum, type OrderInvoice } from "./words";

interface NextTaskProps {
  order: OrderView;
  delivery: ReturnType<typeof useDelivery>;
  answers: ReturnType<typeof useAnswers>;
}

/** Where the questions on this page are, for a link that jumps to them. */
export const QUESTIONS_ID = "questions";
export const DELIVERY_ID = "delivery";

export function NextTask({ order, delivery, answers }: NextTaskProps) {
  const { waiting, sending, problem, closed, answeredId, answer } = answers;
  const [wantsForm, setWantsForm] = useState(false);

  const toCome = sum(order.lines.map(stillToCome));
  const canReceive = order.kind === "goods" && order.status === "open" && toCome > 0;
  // Until the first delivery, counting it is the only thing that helps. The other questions come after it.
  const comesFirst = canReceive && order.receipts.length === 0;

  const asking = (rule: RuleId) => (comesFirst ? [] : waiting.filter((run) => run.decision?.headline === rule));
  const unclear = asking("R9q");
  const bank = asking("R11");
  const isSettledHere = ({ headline }: OrderInvoice) => headline === "R9q" || headline === "R11" || (headline === "R9" && canReceive);
  const others = comesFirst ? [] : [...byNumber(order.invoices).filter((invoice) => isWaiting(invoice) && !isSettledHere(invoice)), ...order.toConfirm];

  const isFormOpen = canReceive && (wantsForm || delivery.isBack || (unclear.length === 0 && !delivery.saved));
  const heldAmount = sum(order.invoices.filter(isWaiting).map(({ total }) => total ?? 0));
  const isSettled = order.invoices.every((invoice) => !isWaiting(invoice)) && order.toConfirm.length === 0;
  const exampleKey = isSettled ? exampleOf(order) : null;

  return (
    <>
      {problem && <Banner kind="attention">{problem}</Banner>}
      {closed && <AnswerResult key={closed.result.run.id} {...closed} exampleKey={exampleKey} />}
      {/* The banner on top of the page links to this. */}
      <div id={QUESTIONS_ID} tabIndex={-1} className="grid gap-4 outline-none empty:hidden">
        {unclear.length > 0 && <WhichInvoice key={unclear.map(({ attempts }) => attempts.length).join()} order={order} runs={unclear} isSending={sending !== null} onAnswer={answer} />}
        {/* The next question gets an empty form. The same question, loaded again after a delivery, keeps what was typed. */}
        {bank.map((run) => (
          <BankQuestion key={`${run.id} ${run.decision!.question!.text}`} run={run} question={run.decision!.question!} isStillHeld={delivery.saved !== null} sending={sending} takesFocus={answeredId === run.id} onAnswer={answer} />
        ))}
        {others.map((invoice) => <OtherQuestion key={invoice.id} invoice={invoice} />)}
      </div>
      {isFormOpen && (
        <div id={DELIVERY_ID} tabIndex={-1} className="scroll-mt-16 outline-none">
          <DeliveryForm order={order} delivery={delivery} waiting={heldAmount > 0 ? formatRupees(heldAmount) : null} takesFocus={wantsForm || delivery.isBack} />
        </div>
      )}
      {canReceive && !isFormOpen && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-ink-soft"><span className="font-medium text-ink">{amountOf(toCome, order.lines)}</span> still to come</p>
          <Button size="small" icon="package" onClick={() => setWantsForm(true)}>Record another delivery</Button>
        </Card>
      )}
      {isSettled && !closed && !canReceive && <NothingToDo order={order} exampleKey={exampleKey} />}
    </>
  );
}
