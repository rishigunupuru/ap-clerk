/** What the rules decided and what people did. The approval is recorded here, exactly once per invoice. */
import { applyCorrections, decisionsOf } from "../rules/decisions";
import { cleanNumber, financialYear } from "../text";
import type { Action, Decision, Facts, HumanDecision, OtherInvoice, Person } from "../types";
import type { AttemptView } from "../views";
import type { Query } from "./client";

// ---------------------------------------------------------------- people

export async function addHumanDecision(q: Query, ws: string, runId: string, action: Action, person: Person): Promise<HumanDecision> {
  const [row] = await q<{ id: string; at: string }>(
    `insert into decisions (workspace_id, run_id, action, person_id, person_name, role)
     values ($1, $2, $3, $4, $5, $6) returning id::text as id, at`,
    [ws, runId, JSON.stringify(action), person.id, person.name, person.role],
  );
  return { ...row, action, personId: person.id, personName: person.name, role: person.role };
}

/** Oldest first. */
export async function listHumanDecisions(q: Query, ws: string, runId: string): Promise<HumanDecision[]> {
  return q<HumanDecision>(
    `select id::text as id, action, person_id as "personId", person_name as "personName", role, at
     from decisions where workspace_id = $1 and run_id = $2 order by decisions.id`,
    [ws, runId],
  );
}

// ---------------------------------------------------------------- the rules' decision

/** Every time the rules ran on this invoice, oldest first. */
export async function listAttempts(q: Query, ws: string, runId: string): Promise<AttemptView[]> {
  return q<AttemptView>(
    `select n, at, trigger, outcome, sentence, failed
     from attempts where workspace_id = $1 and run_id = $2 order by n`,
    [ws, runId],
  );
}

export interface DecisionToSave {
  /** Exactly the facts the decision was made from. They are stored with it. */
  facts: Facts;
  decision: Decision;
  policyVersionId: string;
  /** Why the rules ran, in plain words, e.g. "Invoice received" or "Delivery GRN-3101 recorded". */
  trigger: string;
}

export type SaveDecisionResult =
  | { saved: true; attempt: number }
  /** Another invoice with this number was approved first. Load the facts again and decide again. */
  | { saved: false; reason: "already_approved"; byRunId: string }
  /** The example was started again meanwhile, so this run no longer counts. Stop. */
  | { saved: false; reason: "archived" };

/** Call inside the same tx() as lockForDecision() and loadFacts(). */
export async function saveDecision(q: Query, ws: string, toSave: DecisionToSave): Promise<SaveDecisionResult> {
  const { facts, decision, policyVersionId, trigger } = toSave;
  const runId = facts.runId;

  const [run] = await q<{ archived: boolean }>(
    "select archived from runs where workspace_id = $1 and id = $2 for no key update", [ws, runId]);
  if (!run) throw new Error("No such run in this workspace");
  if (run.archived) return { saved: false, reason: "archived" };

  const result = resultOf(facts, decision);
  await q("delete from approvals where workspace_id = $1 and run_id = $2", [ws, runId]);
  if (decision.outcome === "approved") {
    const earlier = await approve(q, ws, runId, result.vendorCode, result.invoiceNumber, result.invoiceDate);
    if (earlier) return { saved: false, reason: "already_approved", byRunId: earlier };
  }

  await q(
    `update runs set state = 'finished', outcome = $3, headline = $4, sentence = $5, error_message = null,
       vendor_code = $6, invoice_number = $7, invoice_date = $8, po_number = $9, taxable = $10, total = $11,
       accepted_price_rise = $12, billed = $13, service_month = $14, decision = $15, facts = $16,
       policy_version_id = $17, challan_numbers = $18,
       finished_in_ms = coalesce(finished_in_ms, 1000 * extract(epoch from clock_timestamp() - created_at))
     where workspace_id = $1 and id = $2`,
    [ws, runId, result.outcome, decision.headline, decision.sentence, result.vendorCode, result.invoiceNumber, result.invoiceDate,
      result.poNumber, result.taxable, result.total, result.acceptedPriceRise, JSON.stringify(result.billed), result.serviceMonth,
      JSON.stringify(decision), JSON.stringify(facts), policyVersionId, result.challanNumbers],
  );
  const [attempt] = await q<{ n: number }>(
    `insert into attempts (workspace_id, run_id, n, trigger, outcome, sentence, failed)
     select $1, $2, coalesce(max(n), 0) + 1, $3, $4, $5, $6 from attempts where workspace_id = $1 and run_id = $2
     returning n`,
    [ws, runId, trigger, decision.outcome, decision.sentence, decision.failed],
  );
  return { saved: true, attempt: attempt.n };
}

/** The decided invoice as other invoices will see it. These values go in the flat columns of its row. */
export function resultOf(facts: Facts, decision: Decision): Omit<OtherInvoice, "runId" | "seq" | "sha256"> {
  // The same corrected values the rules used, so a corrected number is also the one that can't be approved twice.
  const { reading } = applyCorrections(facts.reading, facts.quality, facts.decisions, facts.today);
  const { taxable, total, acceptedPriceRise, billed, serviceMonth } = decision.ledger;
  return {
    outcome: decision.outcome,
    vendorCode: decision.vendorCode,
    invoiceNumber: reading.invoiceNumber.value,
    invoiceDate: reading.invoiceDate.value,
    poNumber: decision.poNumber ?? reading.poNumber.value,
    taxable, total, acceptedPriceRise, billed, serviceMonth,
    // Printed on the invoice, or linked to it by our receiver. Other invoices can then see which goods are spoken for.
    challanNumbers: [
      ...reading.challanNumbers.flatMap((challan) => challan.value ?? []),
      ...decisionsOf(facts.decisions, "assign_delivery").map((d) => d.action.grn),
    ],
  };
}

/** Records the approval. Returns the other run's id if this invoice number was already approved. */
async function approve(
  q: Query, ws: string, runId: string, vendorCode: string | null, number: string | null, date: string | null,
): Promise<string | null> {
  if (!vendorCode || !number || !date) throw new Error("An approved invoice needs a supplier, a number and a date");
  const key = [ws, vendorCode, cleanNumber(number), financialYear(date)];
  const added = await q(
    `insert into approvals (workspace_id, vendor_code, clean_number, financial_year, run_id)
     values ($1, $2, $3, $4, $5)
     on conflict (workspace_id, vendor_code, clean_number, financial_year) do nothing returning run_id`,
    [...key, runId],
  );
  if (added.length > 0) return null;
  const [earlier] = await q<{ run_id: string }>(
    `select run_id from approvals
     where workspace_id = $1 and vendor_code = $2 and clean_number = $3 and financial_year = $4`, key);
  return earlier.run_id;
}
