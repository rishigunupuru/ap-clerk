"use client";
/** Where to go from here: see this example again from the start, send the same file twice, or go on to the next example. */
import type { ReactNode } from "react";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { midSentence } from "@/lib/client/format";
import { useExample } from "@/lib/client/use-example";
import { FOOL_KEY } from "@/lib/demo/fool";

const isExample = (key: string | null): key is string => key !== null && key !== FOOL_KEY;

/** Small buttons beside the page title. While a question is open, the next example is here instead of in the result. */
export function HeaderSteps({ exampleKey, isOpen }: { exampleKey: string | null; isOpen: boolean }) {
  return isExample(exampleKey) ? <ExampleHeaderSteps exampleKey={exampleKey} isOpen={isOpen} /> : null;
}

function ExampleHeaderSteps({ exampleKey, isOpen }: { exampleKey: string; isOpen: boolean }) {
  const { runAgain, runNext, starting, problem } = useExample(exampleKey);
  return (
    <>
      <Button icon="refresh" loading={starting === "again"} disabled={starting !== null} onClick={runAgain}>Run again</Button>
      {isOpen && <Button loading={starting === "next"} disabled={starting !== null} onClick={runNext}>Next example</Button>}
      {problem && <p role="alert" className="max-w-60 text-problem">{problem}</p>}
    </>
  );
}

/** Only the way on, for the order page while one of its invoices still has a question. */
export function NextExample({ exampleKey }: { exampleKey: string }) {
  const { runNext, starting, problem } = useExample(exampleKey);
  return (
    <>
      <Button loading={starting !== null} onClick={runNext}>Next example</Button>
      {problem && <p role="alert" className="max-w-60 text-problem">{problem}</p>}
    </>
  );
}

interface NextStepsProps {
  exampleKey: string | null;
  /** An approved invoice can be sent again, to show how a repeat is caught. */
  isApproved: boolean;
  /** Another button in the same row. */
  children?: ReactNode;
}

/** The buttons at the end of a result, on the invoice page and on the order page. */
export function NextSteps({ exampleKey, isApproved, children }: NextStepsProps) {
  const isFool = exampleKey === FOOL_KEY;
  return (
    <div className="@container mt-4 border-t border-rule pt-4">
      {isExample(exampleKey) ? <ExampleSteps exampleKey={exampleKey} isApproved={isApproved}>{children}</ExampleSteps> : (
        <div className={BUTTONS}>
          <ButtonLink tone="primary" href={isFool ? "/fool" : "/"}>{isFool ? "Try another trick" : "Check another invoice"}</ButtonLink>
          {children}
        </div>
      )}
    </div>
  );
}

const BUTTONS = "flex flex-wrap gap-2 @max-md:*:w-full";

function ExampleSteps({ exampleKey, isApproved, children }: NextStepsProps & { exampleKey: string }) {
  const { next, runNext, sendTwice, starting, problem } = useExample(exampleKey);
  // Only an approved invoice shows how a repeat is caught.
  const canRepeat = isApproved && sendTwice !== null;
  return (
    <>
      <div className={BUTTONS}>
        <Button tone="primary" loading={starting === "next"} disabled={starting !== null} onClick={runNext}>Next example: {midSentence(next.title)}</Button>
        {canRepeat && <Button icon="copy" loading={starting === "twice"} disabled={starting !== null} onClick={sendTwice}>Send it again</Button>}
        {children}
      </div>
      {canRepeat && <p className="mt-2 text-xs text-ink-faint">Sending the same file again shows how a repeat is caught.</p>}
      {problem && <Banner kind="problem" className="mt-3">{problem}</Banner>}
    </>
  );
}
