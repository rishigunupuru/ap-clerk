"use client";
/** The answer, when nobody has to be asked: approved for payment, blocked or rejected. */
import type { ReactNode, Ref } from "react";
import { AnswerProblemNote } from "@/components/question/answer-problem";
import { asHeadline } from "@/components/question/words";
import { Icon, type IconName } from "@/components/icons";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { DecisionCard } from "@/components/ui/card";
import type { Tone } from "@/components/ui/tones";
import { Words } from "@/components/words";
import { formatTime, shortName } from "@/lib/client/format";
import { useAnswer } from "@/lib/client/use-answer";
import { formatRupees } from "@/lib/money";
import type { RuleId } from "@/lib/types";
import type { ActionResult, RunDetail } from "@/lib/views";
import { NextSteps } from "./next-steps";
import { SameBill } from "./same-bill";

interface ResultCardProps {
  run: RunDetail;
  titleRef: Ref<HTMLHeadingElement>;
  onDone: (result: ActionResult) => void;
  onReload: () => void;
}

export function ResultCard(props: ResultCardProps) {
  if (props.run.outcome === "approved") return <Approved {...props} />;
  return props.run.outcome === "blocked" ? <Blocked {...props} /> : <Rejected {...props} />;
}

function Result({ run, titleRef, tone, icon, strip, title, button, children }: Omit<ResultCardProps, "onDone" | "onReload"> & { tone: Tone; icon: IconName; strip: string; title: string; button?: ReactNode; children: ReactNode }) {
  const last = run.attempts.at(-1);
  const when = last && (run.attempts.length === 1 ? "No one was asked" : `Checked again ${formatTime(last.at)}`);
  return (
    <DecisionCard className="wrap-anywhere" tone={tone} icon={icon} strip={strip} stripEnd={<span className="max-sm:hidden">{when}</span>} titleRef={titleRef} title={<Words>{asHeadline(title)}</Words>}>
      {children}
      <NextSteps exampleKey={run.exampleKey} isApproved={run.outcome === "approved"}>{button}</NextSteps>
    </DecisionCard>
  );
}

/** What a payment depends on most. The other checks are in the table below. */
const MAIN_RULES: RuleId[] = ["R8", "R9", "R10", "R11"];

function Approved({ run, titleRef }: ResultCardProps) {
  const reasons = run.checks.filter((check) => check.rules.some((rule) => MAIN_RULES.includes(rule)));
  return (
    <Result run={run} titleRef={titleRef} tone="approved" icon="check-circle" strip="Approved for payment"
      title={`${formatRupees(run.decision?.ledger.total ?? 0)} is approved against ${run.decision?.poNumber}`}>
      <ul className="mt-3 space-y-1.5">
        {reasons.map((check) => (
          <li key={check.name} className="flex gap-2 text-ink-soft">
            <Icon name={check.status === "note" ? "note" : "check"} className={`mt-0.5 ${check.status === "note" ? "text-ink-faint" : "text-approved-dot"}`} />
            <span><Words>{check.sentence}</Words></span>
          </li>
        ))}
      </ul>
      {run.accountChanged ? <Banner kind="attention" className="mt-3">{run.accountChanged}</Banner>
        : <p className="mt-3 text-xs text-ink-faint">A person still releases the payment, to the account in our records ending {run.vendor?.bankAccountEnding}.</p>}
    </Result>
  );
}

function Blocked({ run, titleRef, onDone, onReload }: ResultCardProps) {
  const { send, sending, problem, clearProblem } = useAnswer(run, onDone);
  const reject = run.decision?.question?.choices[0];
  return (
    <Result run={run} titleRef={titleRef} tone="blocked" icon="cross-circle" strip="Blocked as a duplicate" title={run.sentence}
      button={reject && <Button icon="close" loading={sending !== null} onClick={() => send(reject.action)}>{reject.label}</Button>}>
      {run.duplicateOf && <SameBill run={run} original={run.duplicateOf} />}
      <p className="mt-3 text-ink-soft">
        A duplicate can&apos;t be approved by anyone. It can stay blocked, or {run.acting?.name ?? "a person"} can reject it to close it.
      </p>
      {problem && <AnswerProblemNote problem={problem} onReload={() => { clearProblem(); onReload(); }} />}
    </Result>
  );
}

function Rejected({ run, titleRef }: ResultCardProps) {
  const number = run.reading?.invoiceNumber.value ?? "this invoice";
  return (
    <Result run={run} titleRef={titleRef} tone="rejected" icon="cross-circle" strip="Rejected" title={run.sentence}>
      <p className="mt-2 text-ink-soft">
        <Words>{`Nothing will be paid on ${number}. A corrected invoice is checked as a new one.`}</Words>
        {run.vendor && <> The number in our records for {shortName(run.vendor.name)} is <b className="font-medium whitespace-nowrap text-ink">{run.vendor.phoneOnFile}</b>.</>}
      </p>
    </Result>
  );
}
