"use client";
/** The one question about an invoice, on the invoice page: who has to answer, what they need to know, and their answers. */
import type { RefObject } from "react";
import { DecisionCard } from "@/components/ui/card";
import { STATUS, statusOf } from "@/components/ui/status-pill";
import { Words } from "@/components/words";
import { formatTime } from "@/lib/client/format";
import { useAnswer } from "@/lib/client/use-answer";
import type { Question } from "@/lib/types";
import type { ActionResult, RunDetail } from "@/lib/views";
import { AnswerProblemNote } from "./answer-problem";
import { Compare } from "./compare";
import { QuestionBody } from "./question-body";
import { useTakeOver } from "./use-take-over";
import { answeringPerson, questionTitle, waitsForSecond, who } from "./words";

interface QuestionCardProps {
  run: RunDetail;
  question: Question;
  titleRef: RefObject<HTMLHeadingElement | null>;
  onDone: (result: ActionResult) => void;
  onReload: () => void;
}

export function QuestionCard({ run, question, titleRef, onDone, onReload }: QuestionCardProps) {
  const { send, sending, problem, clearProblem } = useAnswer(run, onDone);
  const second = useTakeOver(titleRef);
  const isWaiting = run.firstApproval !== null && !second.hasTakenOver;
  const person = who(answeringPerson(run, question));
  const check = run.checks.find(({ rules }) => rules.includes(question.rule));

  return (
    <DecisionCard className="wrap-anywhere" tone={STATUS[statusOf(run.state, run.outcome)].tone} icon={isWaiting ? "clock" : "question"} strip={`${isWaiting ? "Waiting" : "One question"} for ${person}`}
      stripEnd={<span className="max-sm:hidden">Asked {formatTime(run.attempts.at(-1)?.at ?? run.createdAt)}</span>}
      titleRef={titleRef} title={<Words>{isWaiting ? waitsForSecond(run, question) : questionTitle(run)}</Words>}>
      <QuestionBody run={run} question={question} compare={check && <Compare check={check} />} {...second} sending={sending} onSend={send}>
        {problem && <AnswerProblemNote problem={problem} onReload={() => { clearProblem(); onReload(); }} />}
      </QuestionBody>
    </DecisionCard>
  );
}
