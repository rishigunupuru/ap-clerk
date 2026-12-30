/** Everything the invoice page shows. Order figures come from the facts the last decision was based on, so they always agree with it. */
import { query } from "../../db/client";
import { listAttempts, listHumanDecisions } from "../../db/decisions";
import { listEvents } from "../../db/events";
import { livePolicy } from "../../db/policies";
import { getRun, listStages, type StoredRun } from "../../db/runs";
import { WAITING_STAGES } from "../../client/stages";
import { PEOPLE } from "../../demo/data";
import { applyCorrections } from "../../rules/decisions";
import type { ActionType, Decision, Facts, HumanDecision, RuleId } from "../../types";
import type { RunDetail } from "../../views";
import { buttonWords, reasonIn } from "../action-words";
import { todayInIndia } from "../clock";
import { noSuchInvoice } from "../errors";
import { failStuckRuns } from "../stuck";
import { approvedOn, billedBy, countReceived } from "./figures";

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

  return {
    id: run.id,
    state: run.state,
    stages: WAITING_STAGES.map((waiting) => stages.find((stage) => stage.key === waiting.key) ?? waiting),
    outcome: run.outcome,
    sentence: run.sentence || run.errorMessage || "",
    decision,
    docType: run.reading?.docType ?? null,
    reading: read?.reading ?? null,
    quality: read?.quality ?? null,
    vendor: vendor ? { code: vendor.code, name: vendor.name, bankAccountEnding: vendor.bankAccount.slice(-4), phoneOnFile: vendor.phoneOnFile } : null,
    order: facts && decision ? orderFigures(facts, decision) : null,
    file: { name: run.file.name, mime: run.file.mime, pages: run.file.pages, url: `/api/runs/${run.id}/file` },
    acting: PEOPLE.find((person) => person.id === decision?.question?.personId) ?? null,
    firstApproval: decision && firstApproval(decision, answers),
    timeline,
    attempts,
    ai: aiFacts(run),
    policyVersion: run.policyVersion ?? policy.version,
    exampleKey: run.exampleKey,
    createdAt: run.createdAt,
    errorMessage: run.errorMessage,
  };
}

/** The facts stored with the last decision. Null before the first one. */
async function factsOf(ws: string, runId: string): Promise<Facts | null> {
  const [row] = await query<{ facts: Facts | null }>("select facts from runs where workspace_id = $1 and id = $2", [ws, runId]);
  return row?.facts ?? null;
}

/** Ordered, received, already billed and this invoice, for each order line. */
function orderFigures(facts: Facts, decision: Decision): RunDetail["order"] {
  const order = facts.purchaseOrders.find((one) => one.number === decision.poNumber);
  if (!order) return null;
  const approved = approvedOn(order, facts.others);
  const receipts = facts.receipts.filter((receipt) => receipt.poNumber === order.number);

  const priceOf = (lineNo: number) => {
    const match = decision.lineMatches.find((one) => one.how !== "bundle" && one.poLineNos.includes(lineNo));
    return facts.reading.lines.find((line) => line.lineNo === match?.invoiceLineNo)?.unitPrice ?? null;
  };
  return {
    number: order.number, title: order.title, kind: order.kind, value: order.value,
    // Accepted price rises don't use up the order, the same as in rule R10.
    usedBefore: approved.reduce((sum, other) => sum + other.taxable - other.acceptedPriceRise, 0),
    lines: order.lines.map((line) => ({
      lineNo: line.lineNo, description: line.description, unit: line.unit, ordered: line.qty,
      ...countReceived(receipts, line),
      billedBefore: billedBy(approved, line.lineNo),
      thisInvoice: decision.ledger.billed.find((one) => one.lineNo === line.lineNo)?.qty ?? 0,
      poPrice: line.unitPrice, invoicePrice: priceOf(line.lineNo),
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

function aiFacts(run: StoredRun): RunDetail["ai"] {
  if (!run.quality || !run.aiSource) return null;
  return { source: run.aiSource, readings: run.quality.readings, costMicroUsd: run.costMicroUsd, ms: run.aiMs, model: run.aiModel ?? "unknown model" };
}
