/**
 * Runs the rules on an invoice and saves the answer. New invoices, people's answers and deliveries all come through here.
 * It always happens inside one transaction that first locks the supplier and the order, so two invoices can never
 * both take the last of an order.
 */
import { isDeepStrictEqual } from "node:util";
import type { Query } from "../db/client";
import { saveDecision } from "../db/decisions";
import { addEvent, type NewEvent } from "../db/events";
import { loadFacts, lockForDecision } from "../db/facts";
import { livePolicy } from "../db/policies";
import { getRun, listInvoices, saveStage, type StoredRun } from "../db/runs";
import { evaluate } from "../rules";
import { ruleInfo } from "../rules/catalog";
import { applyCorrections } from "../rules/decisions";
import type { Decision, OtherInvoice, Outcome, Stage } from "../types";
import type { ChangedRun } from "../views";
import { todayInIndia } from "./clock";
import { noSuchInvoice, outOfDate } from "./errors";
import { checkStages } from "./stages";

/** Why the rules run: a sentence for the history of checks, and what to add to the timeline of invoices it changes. */
export interface Cause {
  trigger: string;
  event: Omit<NewEvent, "runId"> | null;
}

export interface CheckResult extends ChangedRun {
  poNumber: string | null;
  decision: Decision;
  stages: Stage[];
  /** False when the rules gave exactly the same answer as last time. Nothing is saved then. */
  isNew: boolean;
}

/** Approved and rejected invoices are finished. They are never decided again. */
export function isSettled(outcome: Outcome | null): boolean {
  return outcome === "approved" || outcome === "rejected";
}

/** Makes every other decision about this supplier or this invoice wait until our transaction ends. */
export async function lockInvoice(q: Query, ws: string, runId: string): Promise<StoredRun> {
  const load = async () => {
    const run = await getRun(q, ws, runId);
    if (!run?.file || run.archived) throw noSuchInvoice();
    return run;
  };
  const before = await load();
  const poNumber = before.decision?.poNumber ?? before.reading?.poNumber.value;
  await lockForDecision(q, ws, before.vendorCode, poNumber ? [poNumber] : []);
  await q("select 1 from runs where workspace_id = $1 and id = $2 for no key update", [ws, runId]);

  // Someone else may have changed it while we waited, even the supplier it belongs to.
  const run = await load();
  if (run.vendorCode !== before.vendorCode) throw outOfDate();
  return run;
}

/** Runs the rules once on one invoice. Needs lockInvoice() or lockForDecision() first. */
export async function checkInvoice(q: Query, ws: string, runId: string, cause: Cause): Promise<CheckResult> {
  const started = Date.now();
  const before = (await getRun(q, ws, runId))!;
  const policy = await livePolicy(q, ws);
  const decideNow = async () => {
    const facts = await loadFacts(q, ws, runId, { today: todayInIndia(), settings: policy.settings });
    return { facts, decision: evaluate(facts) };
  };
  let { facts, decision } = await decideNow();
  if (decision.vendorCode !== before.vendorCode) {
    // A corrected tax number can point to another supplier. Lock that one too, then look again.
    await lockForDecision(q, ws, decision.vendorCode, []);
    ({ facts, decision } = await decideNow());
  }

  const isNew = !isDeepStrictEqual(JSON.parse(JSON.stringify(decision)), before.decision);
  const stages = checkStages(decision, Date.now() - started);
  if (isNew) {
    const result = await saveDecision(q, ws, { facts, decision, policyVersionId: policy.id, trigger: cause.trigger });
    if (!result.saved) throw new Error(`The decision could not be saved: ${result.reason}`);
    for (const one of stages) await saveStage(q, ws, runId, one);
    if (cause.event) await addEvent(q, ws, { runId, ...cause.event });
    const byPerson = decision.outcome === "rejected" && !decision.headline;
    if (!byPerson) {
      const who = decision.headline ? ruleInfo(decision.headline).name : "All checks";
      await addEvent(q, ws, { runId, whoKind: "rule", who, text: decision.sentence });
    }
  }
  const { reading } = applyCorrections(facts.reading, facts.quality, facts.decisions, facts.today);
  return {
    runId, invoiceNumber: reading.invoiceNumber.value, total: decision.ledger.total, poNumber: decision.poNumber,
    before: before.outcome, after: decision.outcome, sentence: decision.sentence, decision, stages, isNew,
  };
}

const MAX_ROUNDS = 10;

/**
 * Checks the open invoices again, round after round, until nothing changes any more. An approval can use up goods or
 * money that another invoice was counting on. The answer doesn't depend on which invoice comes first.
 */
export async function recheckOpen(
  q: Query, ws: string, isAffected: (invoice: OtherInvoice) => boolean, cause: Cause,
): Promise<CheckResult[]> {
  const results = new Map<string, CheckResult>();
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    let anyNew = false;
    // An invoice without an outcome is still being read. It gets its own first check.
    const open = (await listInvoices(q, ws)).filter((one) => one.outcome !== null && !isSettled(one.outcome) && isAffected(one));
    for (const { runId } of open) {
      const result = await checkInvoice(q, ws, runId, cause);
      const before = results.has(runId) ? results.get(runId)!.before : result.before;
      results.set(runId, { ...result, before });
      anyNew ||= result.isNew;
    }
    if (!anyNew) return [...results.values()];
  }
  throw new Error(`The invoices still changed after ${MAX_ROUNDS} rounds`);
}

/** Checks one invoice, then every other open invoice of the same supplier. Returns the others whose outcome changed. */
export async function checkWithOthers(
  q: Query, ws: string, run: StoredRun, cause: Cause, causeForOthers: Cause,
): Promise<{ own: CheckResult; alsoChanged: ChangedRun[] }> {
  let own = await checkInvoice(q, ws, run.id, cause);
  const isRelated = (other: OtherInvoice) =>
    other.runId === run.id || other.sha256 === run.file!.sha256 || (other.vendorCode !== null && other.vendorCode === own.decision.vendorCode);
  const all = await recheckOpen(q, ws, isRelated, causeForOthers);
  own = all.find((one) => one.runId === run.id) ?? own;
  return { own, alsoChanged: outcomesChanged(all.filter((one) => one.runId !== run.id)) };
}

export function outcomesChanged(results: CheckResult[]): ChangedRun[] {
  return results.filter(({ before, after }) => before !== after).map(asChange);
}

/** Only what the screens need. */
export function asChange({ runId, invoiceNumber, total, before, after, sentence }: ChangedRun): ChangedRun {
  return { runId, invoiceNumber, total, before, after, sentence };
}
