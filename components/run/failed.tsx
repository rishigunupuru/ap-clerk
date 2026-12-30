"use client";
/** The system failed to finish. This says nothing about the invoice itself, and nothing is approved. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { DecisionCard } from "@/components/ui/card";
import { StatusPill } from "@/components/ui/status-pill";
import { StepTracker } from "@/components/ui/step-tracker";
import { callApi, messageOf, postJson } from "@/lib/client/api";
import { formatTime } from "@/lib/client/format";
import { startRun } from "@/lib/client/live-runs";
import { EXAMPLES } from "@/lib/demo/examples";
import type { ActionResult, RunDetail } from "@/lib/views";
import { InvoiceFile } from "./invoice-file";
import { RunLayout } from "./run-layout";
import { StepList } from "./running";

export function Failed({ run, onRecovered }: { run: RunDetail; onRecovered: (run: RunDetail) => void }) {
  const router = useRouter();
  const [isTrying, setIsTrying] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function tryAgain() {
    setIsTrying(true);
    setProblem(null);
    try {
      if (run.reading) {
        // The reading is saved, so only the checks run again. This costs nothing.
        onRecovered((await postJson<ActionResult>(`/api/runs/${run.id}/recheck`)).run);
      } else {
        // An example with one invoice starts over. Of the delivery example, or an upload, only this file is sent again.
        const example = EXAMPLES.find((one) => one.key === run.exampleKey && one.opens === "run");
        router.push(`/runs/${await startRun(example ? { example: example.key } : await sameFile(run))}`);
      }
    } catch (error) {
      setProblem(messageOf(error));
      setIsTrying(false);
    }
  }

  return (
    <RunLayout
      title={run.file.name}
      status={<StatusPill kind="could_not_finish" />}
      facts={[{ label: "Pages", value: run.file.pages }, { label: "Sent", value: formatTime(run.createdAt) }]}
      tracker={<StepTracker stages={run.stages} outcome={null} />}
      decision={
        <DecisionCard tone="problem" icon="warning" strip="AP Clerk couldn't finish" title="This invoice wasn't checked">
          <p className="mt-2 text-ink-soft">{run.errorMessage ?? run.sentence}</p>
          <p className="mt-1 text-ink-soft">Nothing was approved. {run.reading ? "What was read is saved, so trying again only runs the rules." : "Trying again sends the same file once more."}</p>
          <Button tone="primary" size="large" icon="refresh" loading={isTrying} onClick={tryAgain} className="mt-4 max-sm:w-full">Try again</Button>
          {problem && <Banner kind="problem" title="That didn't work either" className="mt-4">{problem}</Banner>}
        </DecisionCard>
      }
      invoice={<InvoiceFile file={run.file} />}
      details={<StepList stages={run.stages} />}
    />
  );
}

/** Fetches the file back from the server, to send it again from the beginning. */
async function sameFile(run: RunDetail): Promise<File> {
  const response = await callApi(run.file.url);
  return new File([await response.blob()], run.file.name, { type: run.file.mime });
}
