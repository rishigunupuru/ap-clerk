/** How far one invoice got, as seven thin blocks. For table rows. */
import type { RunListItem, StepView } from "@/lib/views";
import { STATUS, statusOf } from "./status-pill";
import { stepLabel } from "./steps";
import { TONES } from "./tones";

export function StepBar({ run }: { run: Pick<RunListItem, "state" | "outcome" | "steps" | "stoppedAt"> }) {
  // Sample history was never run here, so it has no steps.
  if (run.steps.length === 0) return null;

  const status = statusOf(run.state, run.outcome);
  const outcomeColour = TONES[STATUS[status].tone].dot;
  const colours: Record<StepView["status"], string> = {
    passed: status === "approved" ? outcomeColour : "bg-chart",
    attention: outcomeColour,
    running: "bg-accent animate-pulse",
    failed: TONES.problem.dot,
    waiting: "bg-rule",
    not_needed: "bg-rule",
  };
  const label = status === "approved" ? "All 7 steps passed" : run.stoppedAt ? `Stopped at ${stepLabel(run.steps, run.stoppedAt).toLowerCase()}` : STATUS[status].word;

  return (
    <span role="img" aria-label={label} className="grid w-30 grid-cols-7 gap-0.5">
      {run.steps.map((step) => <span key={step.key} className={`h-1 rounded-[1px] ${colours[step.status]}`} />)}
    </span>
  );
}
