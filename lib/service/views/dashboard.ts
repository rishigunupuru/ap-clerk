/** The overview: who has to act now, what is held and why, and how the demo's invoices ended. Sample history isn't counted. */
import { ruleInfo } from "../../rules/catalog";
import type { Outcome, RuleId } from "../../types";
import type { DashboardView } from "../../views";
import { failStuckRuns } from "../stuck";
import { listItem, mostUrgentFirst, totalOf } from "./list-item";
import { invoiceRows, needsPerson, type InvoiceRow } from "./rows";

/** Why money is held, in a few words. A rule that isn't here can't hold an invoice, or its own name is clear enough. */
const REASONS: Partial<Record<RuleId, string>> = {
  R3: "Supplier not approved", R4: "Wrong tax number", R5: "Wrong GST", R7: "No valid order", R8: "Price above the order",
  R9: "Goods or work not received", R10: "Over the order value", R11: "Bank account doesn't match",
};
const OUTCOMES: Outcome[] = ["approved", "held", "needs_review", "blocked", "rejected"];

export async function dashboardView(ws: string): Promise<DashboardView> {
  await failStuckRuns(ws);
  const mine = (await invoiceRows(ws)).filter((run) => !run.isHistory);
  const finished = mine.filter((run) => run.state === "finished");
  const waiting = finished.filter(needsPerson);
  const held = finished.filter((run) => run.outcome === "held");
  const timed = finished.filter((run) => run.finishedInMs !== null).reverse();

  return {
    invoices: mostUrgentFirst(mine).map(listItem),
    needsPerson: {
      ...totalOf(waiting),
      people: groupBy(waiting, (run) => run.waitingFor!.id).map((group) => ({ person: group[0].waitingFor!, ...totalOf(group) })),
    },
    held: totalOf(held),
    heldByReason: groupBy(held, (run) => run.headline!).map((group) => ({
      rule: group[0].headline!, reason: REASONS[group[0].headline!] ?? ruleInfo(group[0].headline!).name,
      ...totalOf(group), invoiceNumbers: group.flatMap((run) => run.invoiceNumber ?? []).sort(),
    })).sort((a, b) => b.amount - a.amount),
    byOutcome: OUTCOMES.map((outcome) => ({ outcome, ...totalOf(finished.filter((run) => run.outcome === outcome)) })).filter((one) => one.count > 0),
    approvedWithoutHelp: { ...totalOf(finished.filter((run) => run.isApprovedAtOnce)), of: finished.length },
    neededPerson: { invoices: finished.filter((run) => run.answersNeeded > 0).length, answers: finished.reduce((sum, run) => sum + run.answersNeeded, 0) },
    duplicates: totalOf(finished.filter(isStoppedDuplicate)),
    timeToDecision: { typicalSeconds: median(timed.map((run) => run.finishedInMs! / 1000)), invoices: timed.map((run) => ({ runId: run.id, invoiceNumber: run.invoiceNumber, seconds: run.finishedInMs! / 1000 })) },
  };
}

/** Its main problem was that we had it already, and nobody has let it through. */
function isStoppedDuplicate({ mainProblem, outcome }: InvoiceRow): boolean {
  return (mainProblem === "R6" || mainProblem === "R6s") && (outcome === "blocked" || outcome === "rejected");
}

/** Largest group first. */
function groupBy(runs: InvoiceRow[], key: (run: InvoiceRow) => string): InvoiceRow[][] {
  return [...Map.groupBy(runs, key).values()].sort((a, b) => b.length - a.length || totalOf(b).amount - totalOf(a).amount);
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
