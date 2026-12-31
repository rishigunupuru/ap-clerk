"use client";
/** An invoice that asks for payment to an account we don't have in our records. It is the same question as on the invoice's own page. */
import { useRef } from "react";
import { QuestionBody } from "@/components/question/question-body";
import { useTakeOver } from "@/components/question/use-take-over";
import { answeringPerson, questionTitle, waitsForSecond } from "@/components/question/words";
import { DecisionCard } from "@/components/ui/card";
import { KeyValues } from "@/components/ui/key-values";
import { focusOnMount } from "@/lib/client/focus";
import { formatRupees } from "@/lib/money";
import type { Action, Question } from "@/lib/types";
import type { RunDetail } from "@/lib/views";
import type { AnswerFn } from "./use-answers";

interface BankQuestionProps {
  run: RunDetail;
  question: Question;
  /** True when a delivery has just settled the other invoices, but not this one. */
  isStillHeld: boolean;
  sending: Action | null;
  takesFocus: boolean;
  onAnswer: AnswerFn;
}

export function BankQuestion({ run, question, isStillHeld, sending, takesFocus, onAnswer }: BankQuestionProps) {
  const title = useRef<HTMLHeadingElement>(null);
  const second = useTakeOver(title);
  const isWaiting = run.firstApproval !== null && !second.hasTakenOver;
  const number = run.reading?.invoiceNumber.value ?? "This invoice";

  return (
    <div ref={takesFocus ? focusOnMount : null} tabIndex={-1} className="outline-none">
      <DecisionCard className="wrap-anywhere" tone="held" icon={isWaiting ? "clock" : "alert"} strip={isWaiting ? `${number} waits for ${answeringPerson(run, question).name}` : `${number} is ${isStillHeld ? "still " : ""}held`}
        stripEnd={formatRupees(run.reading?.total.value ?? 0)} titleRef={title} title={isWaiting ? waitsForSecond(run, question) : questionTitle(run)}>
        <QuestionBody run={run} question={question} compare={<TwoAccounts run={run} />} {...second} sending={sending} onSend={(action) => onAnswer(run, action)} />
      </DecisionCard>
    </div>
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
