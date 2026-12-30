"use client";
/** Chooses what to show for one invoice: loading, running, could not finish, or finished. */
import { useEffect } from "react";
import { usePageName, useShell } from "@/components/shell/shell-state";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { STATUS, statusOf } from "@/components/ui/status-pill";
import { useRun } from "@/lib/client/use-run";
import type { RunDetail } from "@/lib/views";
import { Failed } from "./failed";
import { Finished } from "./finished";
import { LoadingRun } from "./loading-run";
import { Running } from "./running";

export function RunScreen({ id }: { id: string }) {
  const { run, setRun, progress, startedAt, fileName, problem, reload } = useRun(id);
  const { refreshWaiting } = useShell();
  usePageName(run?.reading?.invoiceNumber.value ?? fileName);

  // The count in the sidebar follows when this invoice finishes, and after every answer.
  const isDone = run !== null && run.state !== "running";
  useEffect(() => {
    if (isDone) refreshWaiting();
  }, [run, isDone, refreshWaiting]);

  if (problem?.notFound) return <NotFound />;
  return (
    <>
      {/* Always on the page, so screen readers hear the result when it arrives. */}
      <p role="status" className="sr-only">{isDone && announcement(run)}</p>
      {problem && <Card className="mb-4"><ErrorState title="This invoice couldn't be loaded" message={problem.message} onRetry={reload} /></Card>}
      {!progress && !problem && <LoadingRun />}
      {progress && !isDone && <Running file={run?.file ?? null} fileName={fileName} stages={progress} startedAt={startedAt} />}
      {run?.state === "could_not_finish" && <Failed run={run} onRecovered={setRun} />}
      {run?.state === "finished" && <Finished run={run} onChange={setRun} onReload={reload} />}
    </>
  );
}

/** "Held. 100 billed, 80 received." The sentence of a rejected invoice already starts with that word. */
function announcement({ state, outcome, sentence }: RunDetail): string {
  const { word } = STATUS[statusOf(state, outcome)];
  return sentence.startsWith(word) ? sentence : `${word}. ${sentence}`;
}

function NotFound() {
  return (
    <Card>
      <h1 className="sr-only">Invoice not found</h1>
      <EmptyState title="This invoice isn't here any more" action={<ButtonLink href="/invoices" tone="primary">See all invoices</ButtonLink>}>
        Running an example again replaces its earlier invoices. Everything is deleted after 7 days without use.
      </EmptyState>
    </Card>
  );
}
