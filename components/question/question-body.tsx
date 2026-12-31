"use client";
/** Everything under the headline of a question. The invoice page and the order page both use it, so a question reads the same on both. */
import type { ReactNode } from "react";
import { Icon } from "@/components/icons";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Words } from "@/components/words";
import { shortName } from "@/lib/client/format";
import type { Action, Question } from "@/lib/types";
import type { RunDetail } from "@/lib/views";
import { AnswerButtons } from "./answer-buttons";
import { AnswerForm } from "./answer-form";
import { SuggestedOrders } from "./suggested-orders";
import { typedPart } from "./typed-part";
import type { useTakeOver } from "./use-take-over";
import { answeringPerson, questionText, whoElse } from "./words";

interface QuestionBodyProps extends ReturnType<typeof useTakeOver> {
  run: RunDetail;
  question: Question;
  /** What the invoice says beside what our record says. */
  compare: ReactNode;
  /** The answer on its way, if any. */
  sending: Action | null;
  onSend: (action: Action) => void;
  /** Why an answer wasn't recorded. */
  children?: ReactNode;
}

export function QuestionBody({ run, question, compare, hasTakenOver, isLocked, takeOver, sending, onSend, children }: QuestionBodyProps) {
  const first = run.firstApproval;
  const { name } = answeringPerson(run, question);

  if (first && !hasTakenOver) {
    return (
      <>
        <FirstAnswer first={first} />
        <p className="text-ink-soft">This needs two different people. The invoice stays held until {name} answers.</p>
        <Button tone="primary" size="large" className="mt-4" onClick={takeOver}>Continue as {name}</Button>
      </>
    );
  }

  const isCall = question.rule === "R11" && !first;
  const mustType = question.choices.some((choice) => typedPart(choice) !== null);
  const answers = { choices: question.choices, sending, onSend, deliveryHref: `/orders/${run.decision?.poNumber}?invoice=${run.id}` };
  return (
    <>
      {run.suggestedOrders.length > 0 ? <SuggestedOrders orders={run.suggestedOrders} /> : (
        <>
          {compare}
          {first ? (
            <>
              <FirstAnswer first={first} />
              {run.alsoChanges && <Banner kind="attention" className="mb-3">{run.alsoChanges}</Banner>}
              <p className="text-ink-soft">Do you agree with {first.person.name}?</p>
            </>
          ) : isCall && run.vendor ? <CallSupplier vendor={run.vendor} /> : <p className="mt-3 text-ink-soft"><Words>{questionText(run)}</Words></p>}
        </>
      )}
      {mustType ? <AnswerForm {...answers} legend={isCall ? "What did the supplier say?" : `${name}'s answer`} /> : <AnswerButtons {...answers} isLocked={first !== null && isLocked} />}
      {children}
      <p className="mt-3 text-xs text-ink-faint">{whoElse(question)}You answer as {name}. The people in this demo are simulated.</p>
    </>
  );
}

/** What the first of two people answered, and why. The reason is typed by hand, so it can hold text that runs from right to left. */
function FirstAnswer({ first: { person, actionLabel, reason } }: { first: NonNullable<RunDetail["firstApproval"]> }) {
  return (
    <blockquote className="my-3 rounded-md border border-rule bg-sunken px-3 py-2.5">
      <p className="font-medium">{actionLabel}</p>
      {reason && <p className="mt-0.5 text-ink-soft">{person.name}&apos;s reason: <bdi>{reason}</bdi></p>}
    </blockquote>
  );
}

/** The bank question starts with a phone call, and the number must never come from the invoice itself. */
function CallSupplier({ vendor }: { vendor: NonNullable<RunDetail["vendor"]> }) {
  return (
    <p className="mt-3 flex gap-2.5 text-ink-soft">
      <Icon name="phone" className="mt-0.5" />
      <span>
        Call {shortName(vendor.name)} on <b className="font-medium whitespace-nowrap text-ink">{vendor.phoneOnFile}</b>. That is the number in our records. Don&apos;t use one sent with the invoice.
      </span>
    </p>
  );
}
