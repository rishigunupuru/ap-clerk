"use client";
/** The one question about an invoice: who has to answer, what they need to know, and their answers. */
import { useState, type Ref } from "react";
import { Icon } from "@/components/icons";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { DecisionCard } from "@/components/ui/card";
import { STATUS, statusOf } from "@/components/ui/status-pill";
import { Words } from "@/components/words";
import { formatTime, shortName } from "@/lib/client/format";
import { useAnswer } from "@/lib/client/use-answer";
import { personFor } from "@/lib/people";
import { ruleInfo } from "@/lib/rules/catalog";
import type { Question } from "@/lib/types";
import type { ActionResult, RunDetail } from "@/lib/views";
import { AnswerButtons } from "./answer-buttons";
import { AnswerForm } from "./answer-form";
import { AnswerProblemNote } from "./answer-problem";
import { Compare } from "./compare";
import { SuggestedOrders } from "./suggested-orders";
import { typedPart } from "./typed-part";
import { questionText, questionTitle, who } from "./words";

interface QuestionCardProps {
  run: RunDetail;
  question: Question;
  titleRef: Ref<HTMLHeadingElement>;
  onDone: (result: ActionResult) => void;
  onReload: () => void;
}

export function QuestionCard({ run, question, titleRef, onDone, onReload }: QuestionCardProps) {
  const { send, sending, problem, clearProblem } = useAnswer(run, onDone);
  // The second of two people takes over on purpose, not by clicking on in the first one's place.
  const [hasTakenOver, setHasTakenOver] = useState(false);
  const person = run.acting ?? personFor(question.role);
  const { tone } = STATUS[statusOf(run.state, run.outcome)];
  const askedAt = <span className="max-sm:hidden">Asked {formatTime(run.attempts.at(-1)?.at ?? run.createdAt)}</span>;

  if (run.firstApproval && !hasTakenOver) {
    const first = run.firstApproval;
    return (
      <DecisionCard tone={tone} icon="clock" strip={`Waiting for ${who(person)}`} stripEnd={askedAt} titleRef={titleRef} title={`${first.person.name} has answered. ${person.name} must agree too.`}>
        <blockquote className="my-3 rounded-md border border-rule bg-sunken px-3 py-2.5">
          <p className="font-medium">{first.actionLabel}</p>
          {first.reason && <p className="mt-0.5 text-ink-soft">{first.person.name}&apos;s reason: {first.reason}</p>}
        </blockquote>
        <p className="text-ink-soft">This needs two different people. The invoice stays held until {person.name} answers.</p>
        <Button tone="primary" size="large" className="mt-4" onClick={() => setHasTakenOver(true)}>Continue as {person.name}</Button>
      </DecisionCard>
    );
  }

  const check = run.checks.find(({ rules }) => rules.includes(question.rule));
  const isCall = question.rule === "R11" && !run.firstApproval;
  const mustType = question.choices.some((choice) => typedPart(choice) !== null);
  const answers = { choices: question.choices, sending, onSend: send, deliveryHref: `/orders/${run.decision?.poNumber}?invoice=${run.id}` };

  return (
    <DecisionCard tone={tone} icon="question" strip={`One question for ${who(person)}`} stripEnd={askedAt} titleRef={titleRef} title={<Words>{questionTitle(run)}</Words>}>
      {run.suggestedOrders.length > 0 ? <SuggestedOrders orders={run.suggestedOrders} /> : (
        <>
          {check && <Compare check={check} />}
          {isCall && run.vendor ? <CallSupplier vendor={run.vendor} /> : <p className="mt-3 text-ink-soft"><Words>{questionText(run)}</Words></p>}
        </>
      )}
      {run.alsoChanges && <Banner kind="attention" className="mt-3">{run.alsoChanges}</Banner>}
      {mustType ? <AnswerForm {...answers} legend={isCall ? "What did the supplier say?" : `${person.name}'s answer`} /> : <AnswerButtons {...answers} />}
      {problem && <AnswerProblemNote problem={problem} onReload={() => { clearProblem(); onReload(); }} />}
      <p className="mt-3 text-xs text-ink-faint">{whoElse(question)}You answer as {person.name}. The people in this demo are simulated.</p>
    </DecisionCard>
  );
}

/** The bank question starts with a phone call, and the number must never come from the invoice itself. */
function CallSupplier({ vendor }: { vendor: NonNullable<RunDetail["vendor"]> }) {
  return (
    <p className="mt-3 flex gap-2.5 text-ink-soft">
      <Icon name="phone" className="mt-0.5" />
      <span>
        Call {shortName(vendor.name)} on <b className="font-medium whitespace-nowrap text-ink">{vendor.phoneOnFile}</b>. That is the number on file. Don&apos;t use one sent with the invoice.
      </span>
    </p>
  );
}

/** Said before the first person answers, so they know that their yes isn't the last word. */
function whoElse({ rule, role }: Question): string {
  const { role: first, secondRole } = ruleInfo(rule);
  return secondRole && role === first ? `Rejecting takes one person. Any other answer also needs ${who(personFor(secondRole))}. ` : "";
}
