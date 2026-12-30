/** The dashboard: who has to act now, a few figures with a clear meaning, and why invoices stopped. */
import { query } from "../../db/client";
import { listRuns, type ListedRun } from "../../db/runs";
import { ruleInfo } from "../../rules/catalog";
import type { RuleId } from "../../types";
import type { DashboardView } from "../../views";
import { isSettled } from "../decide";
import { failStuckRuns } from "../stuck";

export async function dashboardView(ws: string): Promise<DashboardView> {
  await failStuckRuns(ws);
  const [runs, failures] = await Promise.all([listRuns(query, ws), firstAndLastFailures(ws)]);
  const mine = runs.filter((run) => !run.isHistory);
  const finished = mine.filter((run) => run.state === "finished");
  const waiting = finished.filter((run) => !isSettled(run.outcome));

  /** Its main problem was that we had it already, and nobody has let it through. */
  const isDuplicate = (run: ListedRun) =>
    ["R6", "R6s"].includes(failures.get(run.id)?.last ?? "") && (run.outcome === "blocked" || run.outcome === "rejected");

  return {
    needsYou: waiting,
    past: runs,
    figures: {
      processed: finished.length,
      // Approved the first time the rules ran, so no person had to do anything.
      approvedAlone: finished.filter((run) => run.outcome === "approved" && run.attempts === 1).length,
      heldForChecking: totalOf(waiting),
      duplicatesStopped: totalOf(finished.filter(isDuplicate)),
      medianSeconds: median(finished.flatMap((run) => (run.finishedInMs === null ? [] : [run.finishedInMs / 1000]))),
      aiCostMicroUsd: mine.reduce((sum, run) => sum + run.costMicroUsd, 0),
    },
    whyStopped: whyStopped(finished, failures),
  };
}

interface Failures {
  /** The main problem at the first check and at the latest one. Null when there was none. */
  first: RuleId | null;
  last: RuleId | null;
}

async function firstAndLastFailures(ws: string): Promise<Map<string, Failures>> {
  const rows = await query<{ runId: string } & Failures>(
    `select distinct run_id as "runId", first_value(failed[1]) over each_run as first, last_value(failed[1]) over each_run as last
     from attempts where workspace_id = $1
     window each_run as (partition by run_id order by n rows between unbounded preceding and unbounded following)`,
    [ws],
  );
  return new Map(rows.map((row) => [row.runId, row]));
}

/** Counts each invoice once, under the main problem it had when it arrived. */
function whyStopped(runs: ListedRun[], failures: Map<string, Failures>): DashboardView["whyStopped"] {
  const reasons = new Map<RuleId, ListedRun[]>();
  for (const run of runs) {
    const rule = failures.get(run.id)?.first;
    if (rule) reasons.set(rule, [...(reasons.get(rule) ?? []), run]);
  }
  return [...reasons]
    .map(([rule, stopped]) => ({ rule, name: ruleInfo(rule).name, count: stopped.length, amount: totalOf(stopped) }))
    .sort((a, b) => b.count - a.count || b.amount - a.amount);
}

function totalOf(runs: ListedRun[]): number {
  return runs.reduce((sum, run) => sum + (run.total ?? 0), 0);
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
