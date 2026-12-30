"use client";
/** The invoice page once there is an outcome: the answer and the question first, then the evidence. */
import { useRef, useState } from "react";
import type { ActionResult, ChangedRun, RunDetail } from "@/lib/views";
import { AlsoChanged } from "./also-changed";
import { Checks } from "./checks";
import { InvoiceFile } from "./invoice-file";
import { NextSteps } from "./next-steps";
import { OrderStrip } from "./order-strip";
import { Outcome } from "./outcome";
import { Question } from "./question";
import { Split } from "./split";
import { WhatHappened } from "./what-happened";
import { WhatWasRead } from "./what-was-read";

export function Finished({ run, onChange }: { run: RunDetail; onChange: (run: RunDetail) => void }) {
  const [alsoChanged, setAlsoChanged] = useState<ChangedRun[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);

  function showResult(result: ActionResult) {
    onChange(result.run);
    setAlsoChanged(result.alsoChanged);
    // The button that was pressed is gone, so move the reader to the new outcome.
    heading.current?.focus();
  }

  return (
    <Split
      outcome={<Outcome run={run} headingRef={heading} />}
      next={
        <>
          {/* A new key after every action gives the next question a clean form. */}
          <Question key={run.timeline.length} run={run} onDone={showResult} />
          <AlsoChanged runs={alsoChanged} />
          <NextSteps exampleKey={run.exampleKey} isMain={!run.decision?.question} />
        </>
      }
      invoice={<InvoiceFile file={run.file} />}
      evidence={
        <>
          {run.decision && <Checks decision={run.decision} />}
          {run.order && run.decision && <OrderStrip order={run.order} decision={run.decision} />}
          {run.reading && run.quality && <WhatWasRead reading={run.reading} quality={run.quality} ai={run.ai} />}
          <WhatHappened run={run} />
        </>
      }
    />
  );
}
