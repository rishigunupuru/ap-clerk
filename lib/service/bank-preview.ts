/**
 * What else happens when the finance lead agrees to a bank change. The new account counts for every open invoice of the
 * supplier, so he must see that first. Like the delivery preview, it does the real work and then undoes it.
 */
import { addHumanDecision } from "../db/decisions";
import { formatRupees } from "../money";
import { personFor } from "../people";
import { list } from "../rules/words";
import { checkWithOthers, isSettled, lockInvoice, type CheckResult } from "./decide";
import { tryOut } from "./deliveries";
import { applyEffects } from "./effects";

/** "This also releases SBP-774, ₹1,00,800, and holds SBP-801 and SBP-802." Null when no other invoice is touched. */
export async function whatElseChanges(ws: string, runId: string): Promise<string | null> {
  const others = await tryOut(async (q) => {
    const run = await lockInvoice(q, ws, runId);
    if (isSettled(run.outcome) || !run.decision) return [];
    const agreed = await addHumanDecision(q, ws, runId, { type: "bank_genuine" }, personFor("finance_lead"));
    await applyEffects(q, ws, run, run.decision, agreed);
    const cause = { trigger: "Preview", event: null };
    return (await checkWithOthers(q, ws, run, cause, cause)).others;
  });

  const released = others.filter((one) => one.after === "approved").map((one) => `${nameOf(one)}, ${formatRupees(one.total ?? 0)}`);
  const held = others.filter((one) => one.decision.failed.includes("R11") && !one.failedBefore.includes("R11")).map(nameOf);
  const parts = [released.length > 0 && `releases ${list(released)}`, held.length > 0 && `holds ${list(held)}`].filter(Boolean);
  return parts.length > 0 ? `This also ${parts.join(", and ")}.` : null;
}

const nameOf = ({ invoiceNumber }: CheckResult) => invoiceNumber ?? "an invoice without a number";
