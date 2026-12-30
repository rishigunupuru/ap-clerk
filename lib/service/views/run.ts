/** Everything the invoice page shows. Order figures come from the facts the last decision was based on, so they always agree with it. */
import { query } from "../../db/client";
import { listAttempts, listHumanDecisions } from "../../db/decisions";
import { listEvents } from "../../db/events";
import { livePolicy } from "../../db/policies";
import { getRun, listStages, type StoredRun } from "../../db/runs";
import { WAITING_STAGES } from "../../client/stages";
import { PEOPLE } from "../../demo/data";
import { applyCorrections } from "../../rules/decisions";
import type { ActionType, Decision, Facts, HumanDecision, RuleId, Stage } from "../../types";
import type { OriginalInvoice, RunDetail } from "../../views";
import { buttonWords, reasonIn } from "../action-words";
import { whatElseChanges } from "../bank-preview";
import { accountChangedSince, howAccountChanged } from "../bank-record";
import { todayInIndia } from "../clock";
import { noSuchInvoice } from "../errors";
import { failStuckRuns } from "../stuck";
import { compareChecks } from "./checks";
import { approvedOn, billedBy, countReceived, usedOn } from "./figures";
import { stepsOf, stoppedAt } from "./steps";
import { suggestedOrders } from "./suggested-orders";

export async function runView(ws: string, runId: string): Promise<RunDetail> {
  await failStuckRuns(ws);
  const run = await getRun(query, ws, runId);
  if (!run?.file || run.archived) throw noSuchInvoice();

  const [stages, timeline, attempts, answers, facts, policy] = await Promise.all([
    listStages(query, ws, runId), listEvents(query, ws, runId), listAttempts(query, ws, runId),
    listHumanDecisions(query, ws, runId), factsOf(ws, runId), livePolicy(query, ws),
  ]);
  const { decision } = run;
  const read = run.reading && run.quality ? applyCorrections(run.reading, run.quality, answers, facts?.today ?? todayInIndia()) : null;
  const vendor = facts?.vendors.find((one) => one.code === run.vendorCode);
  const original = facts && decision ? await originalOf(ws, facts, decision) : null;
  // Names come from the code, so an invoice that was stored earlier shows the same words as a new one.
  const shownStages = WAITING_STAGES.map((waiting) => ({ ...waiting, ...stages.find((stage) => stage.key === waiting.key), name: waiting.name }));

  const progress = { ...run, mainProblem: decision?.failed[0] ?? null, stages: Object.fromEntries(stages.map((stage) => [stage.key, stage.status])) };
  const steps = stepsOf(progress);
  const notNeeded = steps.filter((step) => step.status === "not_needed").map((step) => step.key);
  const bankChange = vendor ? await howAccountChanged(ws, vendor) : null;

  return {
    id: run.id,
    state: run.state,
    stages: shownStages,
    steps,
    stoppedAt: stoppedAt(progress),
    checks: facts && decision && read ? compareChecks({ facts, decision, ...read, original, bankChange }, notNeeded) : [],
    suggestedOrders: facts && decision ? suggestedOrders(facts, decision.question, decision.ledger.taxable) : [],
    duplicateOf: original,
    outcome: run.outcome,
    sentence: run.sentence || run.errorMessage || "",
    decision,
    reading: read?.reading ?? null,
    quality: read?.quality ?? null,
    vendor: vendor ? { code: vendor.code, name: vendor.name, bankAccountEnding: vendor.bankAccount.slice(-4), phoneOnFile: vendor.phoneOnFile } : null,
    order: facts && decision ? orderFigures(facts, decision) : null,
    file: { name: run.file.name, mime: run.file.mime, pages: run.file.pages, url: `/api/runs/${run.id}/file` },
    acting: PEOPLE.find((person) => person.id === decision?.question?.personId) ?? null,
    firstApproval: decision && firstApproval(decision, answers),
    accountChanged: run.outcome === "approved" && vendor ? await accountChangedSince(ws, vendor) : null,
    alsoChanges: isBankChange(decision) ? await whatElseChanges(ws, runId) : null,
    timeline,
    attempts,
    ai: aiFacts(run, stages),
    policyVersion: run.policyVersion ?? policy.version,
    exampleKey: run.exampleKey,
    createdAt: run.createdAt,
    finishedInMs: run.finishedInMs,
    errorMessage: run.errorMessage,
  };
}

/** The facts stored with the last decision. Null before the first one. */
async function factsOf(ws: string, runId: string): Promise<Facts | null> {
  const [row] = await query<{ facts: Facts | null }>("select facts from runs where workspace_id = $1 and id = $2", [ws, runId]);
  return row?.facts ?? null;
}

/** The rule that found the duplicate names the original. Here it is looked up, with the day it was approved. */
async function originalOf(ws: string, { others }: Facts, { checks }: Decision): Promise<OriginalInvoice | null> {
  const found = checks.find(({ rule, found }) => (rule === "R6" || rule === "R6s") && found)?.found;
  const named = others.filter((other) => other.invoiceNumber && found?.endsWith(` ${other.invoiceNumber}`));
  const original = named.find((other) => other.outcome === "approved") ?? named[0];
  if (!original) return null;
  const { runId, invoiceNumber, invoiceDate, poNumber, total, outcome } = original;
  const [stored] = await query<{ approvedAt: string | null; isHistory: boolean }>(
    `select a.approved_at as "approvedAt", r.is_history as "isHistory" from runs r
     left join approvals a on a.workspace_id = r.workspace_id and a.run_id = r.id
     where r.workspace_id = $1 and r.id = $2`, [ws, runId]);
  return { runId, invoiceNumber, invoiceDate, poNumber, total, outcome, approvedAt: stored?.approvedAt ?? null, isHistory: stored?.isHistory ?? false };
}

/** Ordered, received, already billed and this invoice, for each order line. */
function orderFigures(facts: Facts, decision: Decision): RunDetail["order"] {
  const order = facts.purchaseOrders.find((one) => one.number === decision.poNumber);
  if (!order) return null;
  const approved = approvedOn(order, facts.others);
  const receipts = facts.receipts.filter((receipt) => receipt.poNumber === order.number);

  return {
    number: order.number, title: order.title, kind: order.kind, value: order.value,
    usedBefore: usedOn(order, facts.others),
    lines: order.lines.map((line) => ({
      lineNo: line.lineNo, description: line.description, unit: line.unit, ordered: line.qty,
      ...countReceived(receipts, line),
      billedBefore: billedBy(approved, line.lineNo),
      thisInvoice: decision.ledger.billed.find((one) => one.lineNo === line.lineNo)?.qty ?? 0,
    })),
  };
}

/** The questions that need two people. When one of them is put to the finance lead, someone else has already agreed. */
const TWO_PEOPLE: Partial<Record<RuleId, ActionType[]>> = { R8: ["accept_price"], R10: ["raise_po"], R11: ["bank_misprint", "bank_genuine"] };

function firstApproval({ question }: Decision, answers: HumanDecision[]): RunDetail["firstApproval"] {
  if (question?.role !== "finance_lead") return null;
  const first = answers.findLast((one) => TWO_PEOPLE[question.rule]?.includes(one.action.type) && one.role !== question.role);
  if (!first) return null;
  return { person: PEOPLE.find((person) => person.id === first.personId)!, actionLabel: buttonWords(first.action), reason: reasonIn(first.action) };
}

/** The finance lead is asked to agree that our record gets a new account. */
function isBankChange(decision: Decision | null): boolean {
  const { role, choices } = decision?.question ?? {};
  return role === "finance_lead" && choices?.[0].action.type === "bank_genuine";
}

function aiFacts(run: StoredRun, stages: Stage[]): RunDetail["ai"] {
  if (!run.quality || !run.aiSource) return null;
  // The two readings of a scan run at the same time, so the step's own time counts and not their sum.
  const ms = stages.find((stage) => stage.key === "read")?.ms ?? run.aiMs;
  return { source: run.aiSource, readings: run.quality.readings, costMicroUsd: run.costMicroUsd, ms, model: run.aiModel ?? "unknown model" };
}
