/**
 * Every invoice for the lists and figures, with what its checks say about help: did the first check approve it, and how
 * many answers do people have to give? One place decides this, so a screen can never take credit for a person's work.
 */
import { query } from "../../db/client";
import { listRuns, type ListedRun } from "../../db/runs";
import { personFor } from "../../people";
import { ruleInfo } from "../../rules/catalog";
import type { Outcome, RuleId } from "../../types";

export interface InvoiceRow extends ListedRun {
  /** The first check approved it. An invoice approved by a later check needed someone to do something first. */
  isApprovedAtOnce: boolean;
  /** Who or what led to the latest check: "Ravi recorded the delivery". */
  lastCause: string;
  /** Answers to every question it was ever stopped with: two where two people must agree. It never goes down. */
  answersNeeded: number;
}

interface CheckRow { runId: string; trigger: string; outcome: Outcome; headline: RuleId | null }

/** Newest first. */
export async function invoiceRows(ws: string): Promise<InvoiceRow[]> {
  const [runs, checks] = await Promise.all([
    listRuns(query, ws),
    query<CheckRow>(`select run_id as "runId", trigger, outcome, failed[1] as headline from attempts where workspace_id = $1 order by n`, [ws]),
  ]);
  const checksOf = Map.groupBy(checks, (check) => check.runId);
  return runs.map((run) => {
    const mine = checksOf.get(run.id) ?? [];
    const questions = new Set(mine.filter(needsPerson).map((check) => check.headline!));
    return {
      ...run,
      isApprovedAtOnce: run.outcome === "approved" && mine.length === 1,
      lastCause: inShort(mine.at(-1)?.trigger ?? ""),
      answersNeeded: [...questions].reduce((sum, rule) => sum + (ruleInfo(rule).secondRole ? 2 : 1), 0),
    };
  });
}

/** A blocked invoice is over: a duplicate can't be approved, whoever answers. */
export function needsPerson({ outcome }: { outcome: Outcome | null }): boolean {
  return outcome === "held" || outcome === "needs_review";
}

/** "On SBP-803, Asha and Farhan agreed that the supplier changed banks" -> "Asha and Farhan agreed on SBP-803" */
function inShort(trigger: string): string {
  const [, invoice, who, did] = /^On (.+), (\w+(?: and \w+)?) (.+)$/.exec(trigger) ?? [];
  if (trigger === "Checked again") return "another check";
  if (!invoice) return trigger.replace(/delivery GRN-\d+$/, "the delivery");
  if (did === "rejected the invoice") return `${who} rejected ${invoice}`;
  return `${who} ${who.endsWith(personFor("finance_lead").name) ? "agreed" : "answered"} on ${invoice}`;
}
