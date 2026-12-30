/**
 * What else happens when the finance lead agrees to a bank change. The new account counts for every open invoice of the
 * supplier, so he must see that first. Like the delivery preview, it does the real work and then undoes it.
 */
import { addHumanDecision } from "../db/decisions";
import { formatRupees } from "../money";
import { personFor } from "../people";
import { list } from "../rules/words";
import { approvedForOldAccount } from "./bank-record";
import { checkWithOthers, isSettled, lockInvoice, type CheckResult } from "./decide";
import { tryOut } from "./deliveries";
import { applyEffects } from "./effects";

/**
 * "This also releases SBP-774, ₹1,00,800. SBP-801 and SBP-802 are already approved for the old account. Check with the
 * supplier before paying them." Null when no other invoice is touched.
 */
export async function whatElseChanges(ws: string, runId: string): Promise<string | null> {
  const { others, approved } = await tryOut(async (q) => {
    const run = await lockInvoice(q, ws, runId);
    if (isSettled(run.outcome) || !run.decision) return { others: [], approved: [] };
    const agreed = await addHumanDecision(q, ws, runId, { type: "bank_genuine" }, personFor("finance_lead"));
    await applyEffects(q, ws, run, run.decision, agreed);
    const cause = { trigger: "Preview", event: null };
    const { others } = await checkWithOthers(q, ws, run, cause, cause);
    return { others, approved: await approvedForOldAccount(q, ws, run.decision.vendorCode!) };
  });

  const released = others.filter((one) => one.after === "approved").map((one) => `${nameOf(one)}, ${formatRupees(one.total ?? 0)}`);
  // An invoice that is held already, for its goods for example, stays held. That is no news.
  const held = others.filter((one) => one.before !== "held" && one.after === "held" && one.decision.headline === "R11").map(nameOf);
  const sentences = [
    ...(released.length > 0 ? [`This also releases ${list(released)}.`] : []),
    ...(held.length > 0 ? [`${list(held)} still ${held.length === 1 ? "shows" : "show"} the old account, so ${held.length === 1 ? "it" : "they"} will be held for that.`] : []),
    ...(approved.length > 0 ? [`${list(approved)} ${approved.length === 1 ? "is" : "are"} already approved for the old account. Check with the supplier before paying ${approved.length === 1 ? "it" : "them"}.`] : []),
  ];
  return sentences.join(" ") || null;
}

const nameOf = ({ invoiceNumber }: CheckResult) => invoiceNumber ?? "an invoice without a number";
