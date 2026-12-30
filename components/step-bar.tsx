/** The progress of one invoice in little space: a bar with a part for each stage, the current one by name, and what the last one found. */
import type { Stage, StageStatus } from "@/lib/types";

const COLOURS: Record<StageStatus, string> = {
  waiting: "bg-rule",
  skipped: "bg-rule",
  running: "bg-accent animate-pulse",
  done: "bg-accent",
  attention: "bg-held",
  error: "bg-problem",
};

export function StepBar({ stages }: { stages: Stage[] }) {
  const step = stages.findIndex((stage) => stage.status === "running" || stage.status === "waiting");
  const lastFinding = stages.findLast((stage) => stage.summary && stage.status !== "running")?.summary;
  return (
    <div className="text-sm text-ink-soft">
      <div aria-hidden="true" className="mb-1.5 flex gap-0.5">
        {stages.map((stage) => <span key={stage.key} className={`h-1.5 flex-1 first:rounded-l-sm last:rounded-r-sm ${COLOURS[stage.status]}`} />)}
      </div>
      <p className="text-ink">{step === -1 ? `All ${stages.length} steps done` : `Step ${step + 1} of ${stages.length}: ${stages[step].name}`}</p>
      <p>{lastFinding ?? "Starting"}</p>
    </div>
  );
}
