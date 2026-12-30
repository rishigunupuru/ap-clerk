/**
 * Puts the starting queue into a new workspace: example invoices that are already decided, so a visitor's first screen
 * isn't empty. They are ordinary rows, stored the same way as an invoice that was just run.
 */
import { cleanNumber, financialYear } from "../text";
import type { Decision, Facts, ReadResult, Stage } from "../types";
import type { Query } from "./client";
import { resultOf } from "./decisions";
import type { NewEvent } from "./events";
import { insertRows } from "./insert-rows";
import { modelsOf } from "./runs";

export interface QueuedInvoice {
  id: string;
  exampleKey: string;
  file: { name: string; samplePath: string; sha256: string };
  read: ReadResult;
  facts: Facts;
  decision: Decision;
  stages: Stage[];
  events: Omit<NewEvent, "runId">[];
  finishedInMs: number;
}

/** One statement per table, however many invoices there are. */
export async function addStartingQueue(q: Query, ws: string, policyId: string, queue: QueuedInvoice[]): Promise<void> {
  await insertRows(q, "documents",
    ["workspace_id", "id", "file_name", "mime", "sha256", "pages", "sample_path"],
    queue.map(({ id, file, read }) => [ws, id, file.name, "application/pdf", file.sha256, read.quality.pages, file.samplePath]));

  await insertRows(q, "runs",
    ["workspace_id", "id", "document_id", "example_key", "state", "outcome", "headline", "sentence", "vendor_code", "invoice_number",
      "invoice_date", "po_number", "taxable", "total", "accepted_price_rise", "billed", "challan_numbers", "service_month", "reading",
      "quality", "decision", "facts", "policy_version_id", "ai_source", "ai_model", "ai_ms", "ai_cost_micro", "finished_in_ms"],
    queue.map(({ id, exampleKey, read, facts, decision, finishedInMs }) => {
      const result = resultOf(facts, decision);
      return [ws, id, id, exampleKey, "finished", result.outcome, decision.headline, decision.sentence, result.vendorCode, result.invoiceNumber,
        result.invoiceDate, result.poNumber, result.taxable, result.total, result.acceptedPriceRise, JSON.stringify(result.billed),
        result.challanNumbers, result.serviceMonth, JSON.stringify(read.reading), JSON.stringify(read.quality), JSON.stringify(decision),
        JSON.stringify(facts), policyId, read.source, modelsOf(read.usage), sum(read.usage.map((one) => one.ms)),
        sum(read.usage.map((one) => one.costMicroUsd)), finishedInMs];
    }));

  await insertRows(q, "run_stages",
    ["workspace_id", "run_id", "key", "name", "status", "summary", "ms"],
    queue.flatMap(({ id, stages }) => stages.map((stage) => [ws, id, stage.key, stage.name, stage.status, stage.summary, stage.ms])));

  await insertRows(q, "attempts",
    ["workspace_id", "run_id", "n", "trigger", "outcome", "sentence", "failed"],
    queue.map(({ id, decision }) => [ws, id, 1, "The invoice arrived", decision.outcome, decision.sentence, decision.failed]));

  await insertRows(q, "events",
    ["workspace_id", "run_id", "who_kind", "who", "text"],
    queue.flatMap(({ id, events }) => events.map((event) => [ws, id, event.whoKind, event.who, event.text])));

  const approved = queue.filter(({ decision }) => decision.outcome === "approved").map(({ id, facts, decision }) => ({ id, ...resultOf(facts, decision) }));
  await insertRows(q, "approvals",
    ["workspace_id", "vendor_code", "clean_number", "financial_year", "run_id"],
    approved.map((one) => [ws, one.vendorCode, cleanNumber(one.invoiceNumber), financialYear(one.invoiceDate!), one.id]));
}

function sum(numbers: number[]): number {
  return numbers.reduce((total, one) => total + one, 0);
}
