"use client";
/** The invoice asks for payment to an account we don't have on file. Asha calls the supplier, and Farhan has to agree. */
import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { DecisionCard } from "@/components/ui/card";
import { RadioCards, TextArea } from "@/components/ui/field";
import { KeyValues } from "@/components/ui/key-values";
import { questionTitle } from "@/components/question/words";
import { focusOnMount } from "@/lib/client/focus";
import { shortName } from "@/lib/client/format";
import { formatRupees } from "@/lib/money";
import { personFor } from "@/lib/people";
import type { Action, Choice } from "@/lib/types";
import type { RunDetail } from "@/lib/views";
import type { AnswerFn } from "./use-answers";
import { personInWords } from "./words";

interface BankQuestionProps {
  run: RunDetail;
  /** True when a delivery has just settled the other invoices, but not this one. */
  isStillHeld: boolean;
  isSending: boolean;
  takesFocus: boolean;
  onAnswer: AnswerFn;
}

export function BankQuestion({ run, isStillHeld, isSending, takesFocus, onAnswer }: BankQuestionProps) {
  const number = run.reading?.invoiceNumber.value ?? "This invoice";
  const amount = formatRupees(run.reading?.total.value ?? 0);
  const finance = personFor("finance_lead");
  const send = (action: Action) => onAnswer(run, action);

  return (
    <div ref={takesFocus ? focusOnMount : null} tabIndex={-1} className="outline-none">
      {run.firstApproval ? (
        <DecisionCard tone="held" icon="clock" strip={`${number} waits for ${finance.name}`} stripEnd={amount} title={firstAnswer(run)}>
          <SecondPerson run={run} isSending={isSending} onSend={send} />
        </DecisionCard>
      ) : (
        <DecisionCard tone="held" icon="alert" strip={`${number} is ${isStillHeld ? "still " : ""}held`} stripEnd={amount} title={questionTitle(run)}>
          <FirstPerson run={run} isSending={isSending} onSend={send} />
        </DecisionCard>
      )}
    </div>
  );
}

interface PersonProps {
  run: RunDetail;
  isSending: boolean;
  onSend: (action: Action) => void;
}

/** Asha asks the supplier and records what they said. */
function FirstPerson({ run, isSending, onSend }: PersonProps) {
  const [chosen, setChosen] = useState<Choice | null>(null);
  const [reason, setReason] = useState("");
  const [hasTried, setHasTried] = useState(false);

  const choices = run.decision?.question?.choices ?? [];
  const finance = personFor("finance_lead");
  const isReasonMissing = chosen?.needsReason === true && reason.trim() === "";

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!chosen) return;
    if (isReasonMissing) return setHasTried(true);
    onSend(chosen.needsReason ? ({ ...chosen.action, reason: reason.trim() } as Action) : chosen.action);
  }

  return (
    <>
      <TwoAccounts run={run} />
      <p className="flex gap-2.5 text-ink-soft">
        <Icon name="phone" className="mt-0.5" />
        <span>{run.acting?.name}, call {shortName(run.vendor?.name ?? "the supplier")} on <b className="font-medium whitespace-nowrap text-ink">{run.vendor?.phoneOnFile}</b>. That is the number on file. Don&apos;t use one sent with an invoice.</span>
      </p>
      <form onSubmit={submit} noValidate className="mt-4 grid gap-3">
        <RadioCards legend="What did the supplier say?" disabled={isSending}
          choices={choices.map(({ action }) => ({ value: action.type, ...wordsFor(action.type, run) }))}
          value={chosen?.action.type ?? null} onChange={(type) => setChosen(choices.find(({ action }) => action.type === type)!)} />
        {chosen?.needsReason && (
          <TextArea label="Who did you speak to, and what did they say?" hint={`${finance.name} reads this before he agrees.`} rows={2} maxLength={300}
            error={hasTried && isReasonMissing ? `Write it down first. ${finance.name} needs it to decide.` : null} value={reason} onChange={(event) => setReason(event.target.value)} />
        )}
        <Button type="submit" tone="primary" size="large" disabled={!chosen} loading={isSending}>Record the answer</Button>
      </form>
      <p className="mt-2 text-xs text-ink-faint">{choices.length > 2 ? "The first two also need" : "The first one also needs"} {personInWords(finance)}.</p>
    </>
  );
}

/** Farhan agrees or rejects. He takes over on purpose, not by clicking on. */
function SecondPerson({ run, isSending, onSend }: PersonProps) {
  const [hasTakenOver, setHasTakenOver] = useState(false);
  const { person: first, reason } = run.firstApproval!;
  const finance = personFor("finance_lead");
  return (
    <>
      {reason && <blockquote className="mt-3 rounded-md bg-sunken px-3 py-2"><p className="text-xs text-ink-faint">{first.name}&apos;s note</p>{reason}</blockquote>}
      <p className="mt-3 text-ink-soft">
        {hasTakenOver ? `You are now standing in for ${finance.name}. Do you agree with ${first.name}?` : `A bank account question needs two people. The invoice stays held until ${personInWords(finance)}, agrees.`}
      </p>
      <div className="mt-4 grid gap-2">
        {!hasTakenOver && <Button tone="primary" size="large" icon="person" onClick={() => setHasTakenOver(true)}>Continue as {finance.name}</Button>}
        {hasTakenOver && run.decision?.question?.choices.map(({ label, action, tone }, i) => (
          <Button key={label} ref={i === 0 ? focusOnMount : null} tone={tone === "danger" ? "danger" : "primary"} disabled={isSending} onClick={() => onSend(action)} className="min-h-10">{label}</Button>
        ))}
      </div>
    </>
  );
}

/** Only the last four digits of an account are ever shown. */
function TwoAccounts({ run }: { run: RunDetail }) {
  const check = run.checks.find(({ rules }) => rules.includes("R11"));
  return (
    <KeyValues className="my-3" items={[
      { label: "Invoice says", value: <Digits text={check?.invoiceSays ?? ""} className="bg-held-fill" /> },
      { label: "Our record says", value: <Digits text={check?.recordSays ?? ""} className="bg-rejected-fill" /> },
    ]} />
  );
}

/** "Ends 0099", with the digits marked. */
function Digits({ text, className }: { text: string; className: string }) {
  const [words, digits] = text.split(/(\d{4})$/);
  return <>{words}{digits && <mark className={`rounded-xs px-1 py-0.5 text-ink ${className}`}>{digits}</mark>}</>;
}

function wordsFor(type: Action["type"], run: RunDetail): { label: string; note: string } {
  if (type === "bank_misprint") return { label: "Misprint", note: `Pay the account on file, ending ${run.vendor?.bankAccountEnding}` };
  if (type === "bank_genuine") return { label: "They changed banks", note: "Update our record" };
  return { label: "They didn't send this", note: "Reject as suspected fraud" };
}

function firstAnswer(run: RunDetail): string {
  const { person } = run.firstApproval!;
  const isMisprint = run.decision?.question?.choices[0].action.type === "bank_misprint";
  return `${person.name} says ${isMisprint ? "it is a misprint" : "they changed banks"}`;
}
