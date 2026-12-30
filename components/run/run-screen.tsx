"use client";
/** Chooses what to show for one invoice: loading, working, could not finish, or finished. */
import { Problem, Empty, Loading } from "@/components/notice";
import { STATUS, statusOf } from "@/components/status";
import { ButtonLink } from "@/components/button";
import { useRun } from "@/lib/client/use-run";
import type { Stage } from "@/lib/types";
import type { RunDetail } from "@/lib/views";
import { Failed } from "./failed";
import { Finished } from "./finished";
import { Working } from "./working";

export function RunScreen({ id }: { id: string }) {
  const { run, setRun, stages, startedAt, problem, reload } = useRun(id);

  if (problem?.notFound) {
    return (
      <div className="pt-16">
        <Empty title="This invoice isn't here any more">
          <p className="mb-4">Starting an example again clears its earlier invoices, and everything is deleted after 7 days without a new invoice.</p>
          <ButtonLink href="/" tone="main">Choose an example</ButtonLink>
        </Empty>
      </div>
    );
  }

  return (
    <div className="pt-6 sm:pt-8">
      {/* Always on the page, so screen readers hear each change. */}
      <p role="status" className="sr-only">{announcement(run, stages)}</p>
      {problem && <div className="mb-6"><Problem message={problem.message} onRetry={reload} /></div>}
      {!stages && !problem && <Loading what="this invoice" />}
      {stages && (!run || run.state === "running") && <Working file={run?.file ?? null} stages={stages} startedAt={startedAt} />}
      {run?.state === "could_not_finish" && <Failed run={run} onRecovered={setRun} />}
      {run?.state === "finished" && <Finished run={run} onChange={setRun} />}
    </div>
  );
}

function announcement(run: RunDetail | null, stages: Stage[] | null): string {
  if (run && run.state !== "running") return `${STATUS[statusOf(run.state, run.outcome)].word}. ${run.sentence}`;
  const last = stages?.findLast((stage) => stage.summary && stage.status !== "waiting" && stage.status !== "running");
  return last ? `${last.name}: ${last.summary}` : "";
}
