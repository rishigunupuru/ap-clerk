"use client";
/** The invoice page once there is an outcome: the question or the result first, then the evidence. */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { QuestionCard } from "@/components/question/question-card";
import { Banner } from "@/components/ui/banner";
import { StatusPill, statusOf } from "@/components/ui/status-pill";
import { StepTracker } from "@/components/ui/step-tracker";
import { formatDate, formatSeconds, shortName } from "@/lib/client/format";
import { formatMoney } from "@/lib/money";
import type { ActionResult, ChangedRun, CheckView, RunDetail } from "@/lib/views";
import { Details } from "./details";
import { InvoiceFile, type Mark } from "./invoice-file";
import { HeaderSteps } from "./next-steps";
import { OrderStrip } from "./order-strip";
import { ResultCard } from "./result-card";
import { RunLayout } from "./run-layout";
import { WhatChanged } from "./what-changed";

interface FinishedProps {
  run: RunDetail;
  onChange: (run: RunDetail) => void;
  onReload: () => void;
}

export function Finished({ run, onChange, onReload }: FinishedProps) {
  // Both are known only right after an answer on this page.
  const [moved, setMoved] = useState<ChangedRun[]>([]);
  const [checksBefore, setChecksBefore] = useState<CheckView[] | null>(null);
  const [mark, setMark] = useState<Mark | null>(() => bankDetailsIn(run));
  const [answers, setAnswers] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);

  // The button that was pressed is gone, so the keyboard, screen readers and small screens move to the new headline.
  useEffect(() => {
    if (answers === 0) return;
    title.current?.focus({ preventScroll: true });
    title.current?.scrollIntoView({ block: "nearest" });
  }, [answers]);

  const { reading, decision } = run;
  const isBlocked = run.outcome === "blocked";
  // A blocked invoice can be closed by a person, but nobody has to.
  const question = isBlocked ? null : decision?.question ?? null;

  function showResult(result: ActionResult) {
    setChecksBefore(run.checks);
    setMoved(result.alsoChanged);
    onChange(result.run);
    setAnswers(answers + 1);
  }

  return (
    <RunLayout
      title={[shortName(run.vendor?.name ?? reading?.supplierName.value ?? ""), reading?.invoiceNumber.value].filter(Boolean).join(", ") || run.file.name}
      status={<StatusPill kind={statusOf(run.state, run.outcome)} />}
      facts={[
        ...amounts(run),
        { label: "Dated", value: reading?.invoiceDate.value ? formatDate(reading.invoiceDate.value) : "Not printed" },
        { label: "Order", value: run.order ? <Link href={`/orders/${run.order.number}`} className="whitespace-nowrap text-accent hover:underline">{run.order.number}</Link> : <bdi className="wrap-anywhere">{reading?.poNumber.value ?? "Not printed"}</bdi> },
        ...(run.finishedInMs !== null ? [{ label: "Checked in", value: formatSeconds(run.finishedInMs) }] : []),
      ]}
      actions={<HeaderSteps exampleKey={run.exampleKey} isOpen={question !== null} />}
      tracker={
        <StepTracker stages={run.stages} steps={run.steps} stoppedAt={run.stoppedAt} outcome={run.outcome} waitingFor={question && run.acting?.name} />
      }
      notice={<WhatChanged run={run} moved={moved} />}
      decision={question
        // A new key after every answer gives the next question an empty form.
        ? <QuestionCard key={run.timeline.length} run={run} question={question} titleRef={title} onDone={showResult} onReload={onReload} />
        : <ResultCard run={run} titleRef={title} onDone={showResult} onReload={onReload} />}
      invoice={<InvoiceFile file={run.file} mark={mark} />}
      details={
        <>
          {/* Left out while the question itself is about these words. */}
          {run.quality?.instructionText.filter((text) => !run.sentence.includes(text.replace(/\.$/, ""))).map((text) => (
            <Banner key={text} kind="attention" title="This file contains instructions for the AI">
              The words &ldquo;<bdi>{text}</bdi>&rdquo; have no effect. Claude only copies fields, and fixed rules decide.
            </Banner>
          ))}
          {run.order && decision && <OrderStrip order={run.order} decision={decision} />}
          <Details run={run} checksBefore={checksBefore} mark={mark} onMark={setMark} />
        </>
      }
    />
  );
}

/** After a credit note, less is paid than was billed. Then both amounts are shown. */
function amounts({ reading, decision, outcome }: RunDetail) {
  const billed = reading?.total.value ?? null;
  if (!reading || billed === null) return [{ label: "Amount", value: "Not read" }];
  const write = (amount: number) => <span className="whitespace-nowrap tabular-nums">{formatMoney(amount, reading.currency.value)}</span>;
  const toPay = decision?.ledger.total ?? billed;
  if (toPay === billed || outcome === "rejected") return [{ label: "Amount", value: write(billed) }];
  return [{ label: "Amount to pay", value: write(toPay) }, { label: "Billed", value: write(billed) }];
}

/** When the bank details are the problem, they are marked on the invoice from the start. */
function bankDetailsIn({ reading, decision }: RunDetail): Mark | null {
  const { source, page } = reading?.bankAccount ?? {};
  return decision?.headline === "R11" && source ? { page: page ?? 1, words: source, isPicked: false } : null;
}
