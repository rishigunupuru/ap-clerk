"use client";
/** The system failed to finish. This is the only outcome shown in red: the invoice itself may be fine. */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { Problem } from "@/components/notice";
import { StageList } from "@/components/stage-list";
import { Status } from "@/components/status";
import { callApi, messageOf, postJson } from "@/lib/client/api";
import { startRun } from "@/lib/client/live-runs";
import { EXAMPLES } from "@/lib/demo/examples";
import type { Stage } from "@/lib/types";
import type { ActionResult, RunDetail } from "@/lib/views";
import { InvoiceFile } from "./invoice-file";
import { Split } from "./split";

/** Steps after the failure never started, so they aren't waiting for anything. */
const notStarted = (stage: Stage): Stage => (stage.status === "waiting" ? { ...stage, status: "skipped" } : stage);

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
    <Split
      outcome={
        <>
          <Status kind="could_not_finish" large />
          <h1 className="mt-3 text-xl font-semibold tracking-tight">AP Clerk couldn&apos;t finish checking {run.file.name}</h1>
          <p className="mt-2 mb-5 text-ink-soft">{run.errorMessage ?? run.sentence} Nothing was approved.</p>
          <Button tone="main" busy={isTrying} onClick={tryAgain}>Try again</Button>
          {problem && <div className="mt-4"><Problem message={problem} /></div>}
        </>
      }
      next={<StageList stages={run.stages.map(notStarted)} />}
      invoice={<InvoiceFile file={run.file} />}
    />
  );
}

/** Fetches the file back from the server, to send it again from the beginning. */
async function sameFile(run: RunDetail): Promise<File> {
  const response = await callApi(run.file.url);
  return new File([await response.blob()], run.file.name, { type: run.file.mime });
}
