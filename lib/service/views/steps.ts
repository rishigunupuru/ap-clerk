/** The seven steps as the step bars show them. Lists and the invoice page both use this, so they always agree. */
import { WAITING_STAGES } from "../../client/stages";
import type { ListedRun } from "../../db/runs";
import type { StageStatus } from "../../types";
import type { StepView } from "../../views";
import { stepOf } from "../stages";

type Progress = Pick<ListedRun, "state" | "outcome" | "mainProblem" | "stages">;

const STATUS: Record<StageStatus, StepView["status"]> = {
  done: "passed", attention: "attention", running: "running", error: "failed", waiting: "waiting", skipped: "waiting",
};

export function stepsOf(run: Progress): StepView[] {
  const stopped = stoppedAt(run);
  // Nothing that comes after a duplicate or a rejection matters any more.
  const isOver = (run.outcome === "blocked" || run.outcome === "rejected") && stopped !== null;
  return WAITING_STAGES.map(({ key, name }, i) => {
    const status = STATUS[run.stages[key] ?? "waiting"];
    if (isOver && i + 1 > stopped) return { key, name, status: "not_needed" };
    // The rules have finished, but the decision itself waits for a person.
    const isUndecided = key === "decide" && (run.outcome === "held" || run.outcome === "needs_review");
    return { key, name, status: isUndecided ? "waiting" : status };
  });
}

/** The step with the main problem, counted from 1. */
export function stoppedAt({ state, mainProblem, stages }: Progress): number | null {
  const index = WAITING_STAGES.findIndex(({ key }) => (state === "could_not_finish" ? stages[key] === "error" : mainProblem !== null && key === stepOf(mainProblem)));
  return index === -1 ? null : index + 1;
}
