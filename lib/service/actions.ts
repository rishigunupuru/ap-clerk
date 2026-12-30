/**
 * A person answers the question on an invoice. The server checks that the question really offers this answer, decides
 * who is acting, records it, and checks the invoice and the supplier's other open invoices again. All or nothing.
 */
import { isDeepStrictEqual } from "node:util";
import { type Query, tx } from "../db/client";
import { addHumanDecision, listAttempts, listHumanDecisions } from "../db/decisions";
import { addEvent } from "../db/events";
import { listOrders } from "../db/orders";
import type { StoredRun } from "../db/runs";
import type { Action, Person } from "../types";
import type { ActionResult } from "../views";
import { reasonIn, whatTheyDid } from "./action-words";
import { completeAnswer, findButton, isAlwaysAllowed, whoActs } from "./answers";
import { checkInvoice, checkWithOthers, isSettled, lockInvoice } from "./decide";
import { applyEffects } from "./effects";
import { outOfDate, ServiceError } from "./errors";
import { runView } from "./views/run";

/** `attempt` is how many checks of this invoice the person's screen was showing. If there were more since, the answer is refused. */
export async function act(ws: string, runId: string, sent: Action, attempt?: number): Promise<ActionResult> {
  const alsoChanged = await tx(async (q) => {
    const run = await lockInvoice(q, ws, runId);
    refuseUnlessOpen(run);
    if (attempt !== undefined && attempt !== (await listAttempts(q, ws, runId)).length) return null;

    // The policy or the date may have changed since the last check. Then the answer was to a question that no longer stands.
    const { decision, isNew } = await checkInvoice(q, ws, runId, { trigger: "Checked again", event: null });
    if (isNew) return null;
    const { question } = decision;
    const button = findButton(sent, question);
    const orderLines = (await listOrders(q, ws)).find((order) => order.number === decision.poNumber)?.lines ?? [];
    if (!button && !isAlwaysAllowed(sent, decision, orderLines)) return null;

    const action = completeAnswer(sent, button?.needsReason ?? false);
    const person = whoActs(action, question);
    if (await isRepeatedClick(q, ws, runId, action, person)) return null;

    const made = await addHumanDecision(q, ws, runId, action, person);
    const did = whatTheyDid(action);
    const who = `${person.name}, ${person.title}`;
    const reason = reasonIn(action);
    await addEvent(q, ws, { runId, whoKind: "person", who, text: `${did[0].toUpperCase()}${did.slice(1)}.${reason ? ` Reason: ${reason}` : ""}` });
    await applyEffects(q, ws, run, decision, made);

    const trigger = `${person.name} ${did}`;
    const elsewhere = `On ${run.reading?.invoiceNumber.value ?? "another invoice"}, ${trigger}`;
    return (await checkWithOthers(q, ws, run, { trigger, event: null },
      { trigger: elsewhere, event: { whoKind: "person", who, text: `${elsewhere}.` } })).alsoChanged;
  });
  // A new check is saved even though the answer is refused, so reloading the page shows the new question.
  if (alsoChanged === null) throw outOfDate();
  return { run: await runView(ws, runId), alsoChanged };
}

/** Runs the rules again on the saved reading. No AI, no cost. Also how "Try again" works once an invoice has been read. */
export async function recheck(ws: string, runId: string): Promise<ActionResult> {
  const alsoChanged = await tx(async (q) => {
    const run = await lockInvoice(q, ws, runId);
    if (isSettled(run.outcome)) return [];
    if (!run.reading) throw new ServiceError(409, "This invoice hasn't been read yet. Send the file again.");
    const cause = { trigger: "Checked again", event: null };
    return (await checkWithOthers(q, ws, run, cause, cause)).alsoChanged;
  });
  return { run: await runView(ws, runId), alsoChanged };
}

function refuseUnlessOpen({ state, outcome }: StoredRun): void {
  if (outcome === "approved") throw new ServiceError(409, "This invoice is already approved for payment.");
  if (outcome === "rejected") throw new ServiceError(409, "This invoice was already rejected.");
  if (state === "running") throw new ServiceError(409, "This invoice is still being checked. Wait a moment.");
  if (state === "could_not_finish") throw new ServiceError(409, "This invoice hasn't been checked yet. Try again first.");
}

/**
 * The first of two people always gives a reason. If the very same answer with the same reason arrives again, it is the
 * first person's click sent twice, and it must not count as the second person agreeing.
 */
async function isRepeatedClick(q: Query, ws: string, runId: string, action: Action, person: Person): Promise<boolean> {
  const last = (await listHumanDecisions(q, ws, runId)).at(-1);
  return last !== undefined && last.personId !== person.id && reasonIn(action) !== null && isDeepStrictEqual(last.action, action);
}
