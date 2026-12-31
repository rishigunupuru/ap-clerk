/** Turns a stored invoice into a row of a list, and puts rows in the order people want to see them. */
import { formatRupees } from "../../money";
import { isDate } from "../../rules/invoice";
import type { Question } from "../../types";
import type { RunListItem, Total } from "../../views";
import { needsPerson, type InvoiceRow } from "./rows";
import { stepsOf, stoppedAt } from "./steps";

export function listItem(run: InvoiceRow): RunListItem {
  const { id, vendorName, invoiceNumber, poNumber, total, state, outcome, headline, sentence, createdAt, finishedInMs, costMicroUsd, exampleKey, isHistory } = run;
  return {
    id, vendorName, invoiceNumber, invoiceDate: isDate(run.invoiceDate) ? run.invoiceDate : null, poNumber, total, state, outcome, headline, sentence,
    short: shortSentence(run),
    steps: isHistory ? [] : stepsOf(run),
    stoppedAt: stoppedAt(run),
    waitingFor: needsPerson(run) ? run.waitingFor : null,
    createdAt, finishedInMs, costMicroUsd, exampleKey, isHistory,
  };
}

/** What happened, short enough for one table row. Rules that aren't listed here already have a short sentence. */
function shortSentence({ state, outcome, headline, headlineCheck, sentence, question, isHistory, isApprovedAtOnce, lastCause }: InvoiceRow): string {
  if (isHistory) return "Approved before this demo began.";
  if (state === "running") return "Being checked now.";
  if (outcome === "approved") return isApprovedAtOnce ? "Everything matches. No one was asked." : `Approved after ${lastCause}.`;
  const { found, expected, atRisk } = headlineCheck ?? {};
  const orders = ordersToConfirm(question);
  if (headline === "R7s" && orders.length === 1) return `No order number (PO) is printed. Is this ${orders[0]}?`;
  if (headline === "R7s" && orders.length > 1) return `No order number (PO) is printed. ${orders.length} open orders fit.`;
  if (headline === "R6" && found) return `${found.replace("Same as", "The same bill as")}.`;
  if (headline === "R10" && atRisk) return `This goes ${formatRupees(atRisk)} over the order value.`;
  if (headline === "R11" && found?.startsWith("Account ending ")) return `Bank account ends ${found.slice(-4)}, not ${expected!.slice(-4)}.`;
  return sentence;
}

/** The orders a person is asked to choose from. */
export function ordersToConfirm(question: Question | null): string[] {
  return (question?.choices ?? []).flatMap(({ action }) => (action.type === "confirm_po" ? [action.poNumber] : []));
}

const ORDER = ["running", "could_not_finish", "needs_review", "held", "blocked", "approved", "rejected"];

/** What is still going on first, then what waits for a person. The biggest amount comes first in each group. */
export function mostUrgentFirst(runs: InvoiceRow[]): InvoiceRow[] {
  const place = (run: InvoiceRow) => ORDER.indexOf(run.outcome ?? run.state);
  return runs.toSorted((a, b) => place(a) - place(b) || (b.total ?? 0) - (a.total ?? 0));
}

export function totalOf(runs: { total: number | null }[]): Total {
  return { count: runs.length, amount: runs.reduce((sum, run) => sum + (run.total ?? 0), 0) };
}
