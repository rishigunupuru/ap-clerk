/** One invoice's journey: started, read, decided or failed. Saving a decision is in decisions.ts. */
import { randomUUID } from "node:crypto";
import { PEOPLE } from "../demo/data";
import { findVendor } from "../rules/invoice";
import type {
  Decision, Facts, Outcome, OtherInvoice, Paise, Reading, ReadingQuality, ReadResult, RuleId, RunState, Stage,
} from "../types";
import type { RunListItem } from "../views";
import type { Query } from "./client";
import { storable } from "./storable";
import { listVendors } from "./vendors";

// ---------------------------------------------------------------- writing

/** Starts a run for a stored file and returns its id. */
export async function createRun(q: Query, ws: string, run: { documentId: string; exampleKey: string | null }): Promise<string> {
  const id = randomUUID();
  await q("insert into runs (workspace_id, id, document_id, example_key) values ($1, $2, $3, $4)",
    [ws, id, run.documentId, run.exampleKey]);
  return id;
}

export async function saveStage(q: Query, ws: string, runId: string, stage: Stage): Promise<void> {
  await q(
    `insert into run_stages (workspace_id, run_id, key, name, status, summary, ms) values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (workspace_id, run_id, key)
     do update set name = excluded.name, status = excluded.status, summary = excluded.summary, ms = excluded.ms`,
    [ws, runId, stage.key, stage.name, stage.status, stage.summary, stage.ms],
  );
}

/**
 * Stores what Claude read. The supplier and the main values also go in flat columns, so that lists and other
 * invoices' checks can see this invoice before it is decided.
 */
export async function saveReading(q: Query, ws: string, runId: string, result: ReadResult): Promise<void> {
  const { reading, quality, usage, source } = storable(result);
  const vendor = findVendor(reading, await listVendors(q, ws));
  await q(
    `update runs set reading = $3, quality = $4, ai_source = $5, ai_model = $6, ai_ms = $7, ai_cost_micro = $8,
       invoice_number = $9, invoice_date = $10, po_number = $11, taxable = $12, total = $13,
       challan_numbers = $14, service_month = $15, vendor_code = $16
     where workspace_id = $1 and id = $2`,
    [ws, runId, JSON.stringify(reading), JSON.stringify(quality), source, usage[0]?.model ?? null,
      usage.reduce((sum, u) => sum + u.ms, 0), usage.reduce((sum, u) => sum + u.costMicroUsd, 0),
      reading.invoiceNumber.value, reading.invoiceDate.value, reading.poNumber.value, reading.taxable.value,
      reading.total.value, reading.challanNumbers.flatMap((c) => c.value ?? []), reading.serviceMonth.value,
      vendor?.code ?? null],
  );
}

/** The system failed, not the invoice. Only a run that is still going can fail. */
export async function failRun(q: Query, ws: string, runId: string, message: string): Promise<void> {
  await q(
    `update runs set state = 'could_not_finish', error_message = $3
     where workspace_id = $1 and id = $2 and state = 'running'`,
    [ws, runId, message],
  );
}

// ---------------------------------------------------------------- reading

export interface StoredRun {
  id: string;
  seq: number;
  state: RunState;
  outcome: Outcome | null;
  sentence: string;
  errorMessage: string | null;
  vendorCode: string | null;
  /** Everything except the bytes. Null for sample history, which has no file. */
  file: { id: string; name: string; mime: string; pages: number; sha256: string; samplePath: string | null } | null;
  reading: Reading | null;
  quality: ReadingQuality | null;
  decision: Decision | null;
  policyVersion: number | null;
  aiSource: "live" | "saved" | null;
  aiModel: string | null;
  aiMs: number;
  costMicroUsd: number;
  exampleKey: string | null;
  isHistory: boolean;
  archived: boolean;
  createdAt: string;
}

export async function getRun(q: Query, ws: string, runId: string): Promise<StoredRun | null> {
  const [run] = await q<StoredRun>(
    `select r.id, r.seq, r.state, r.outcome, r.sentence, r.error_message as "errorMessage",
            r.vendor_code as "vendorCode", r.reading, r.quality, r.decision, p.version as "policyVersion",
            r.ai_source as "aiSource", r.ai_model as "aiModel", r.ai_ms as "aiMs", r.ai_cost_micro as "costMicroUsd",
            r.example_key as "exampleKey", r.is_history as "isHistory", r.archived, r.created_at as "createdAt",
            case when d.id is not null then json_build_object(
              'id', d.id, 'name', d.file_name, 'mime', d.mime, 'pages', d.pages,
              'sha256', d.sha256, 'samplePath', d.sample_path) end as file
     from runs r
     left join documents d on d.workspace_id = r.workspace_id and d.id = r.document_id
     left join policy_versions p on p.workspace_id = r.workspace_id and p.id = r.policy_version_id
     where r.workspace_id = $1 and r.id = $2`,
    [ws, runId],
  );
  return run ?? null;
}

/** In the order the stages happen. */
export async function listStages(q: Query, ws: string, runId: string): Promise<Stage[]> {
  return q<Stage>(
    `select key, name, status, summary, ms from run_stages where workspace_id = $1 and run_id = $2
     order by array_position(array['receive', 'read', 'check_reading', 'vendor', 'match', 'payment', 'decide'], key)`,
    [ws, runId],
  );
}

/** `attempts` is how many times the rules ran. An invoice approved on the first one needed no person. */
export type ListedRun = RunListItem & { attempts: number };

/** Every invoice in the workspace, newest first. Runs archived by starting an example again are left out. */
export async function listRuns(q: Query, ws: string): Promise<ListedRun[]> {
  const rows = await q<Omit<ListedRun, "waitingFor"> & { waitingForId: string | null }>(
    `select r.id, coalesce(v.name, r.reading #>> '{supplierName,value}') as "vendorName",
            r.invoice_number as "invoiceNumber", r.po_number as "poNumber", r.total, r.state, r.outcome, r.headline,
            r.sentence, r.decision #>> '{question,personId}' as "waitingForId", r.created_at as "createdAt",
            r.finished_in_ms as "finishedInMs", r.ai_cost_micro as "costMicroUsd", r.example_key as "exampleKey",
            r.is_history as "isHistory",
            (select count(*) from attempts a where a.workspace_id = r.workspace_id and a.run_id = r.id) as attempts
     from runs r
     left join vendors v on v.workspace_id = r.workspace_id and v.code = r.vendor_code
     where r.workspace_id = $1 and not r.archived
     order by r.created_at desc, r.seq desc`,
    [ws],
  );
  return rows.map(({ waitingForId, ...row }) => ({
    ...row,
    waitingFor: PEOPLE.find((person) => person.id === waitingForId) ?? null,
  }));
}

/** Every invoice that counts, reduced to what the rules need. Archived runs and runs that failed don't count. */
export async function listInvoices(q: Query, ws: string): Promise<OtherInvoice[]> {
  return q<OtherInvoice>(
    `select r.id as "runId", r.seq, coalesce(d.sha256, '') as sha256, r.vendor_code as "vendorCode",
            r.invoice_number as "invoiceNumber", r.invoice_date as "invoiceDate", r.po_number as "poNumber", r.outcome,
            coalesce(r.taxable, 0) as taxable, coalesce(r.total, 0) as total,
            r.accepted_price_rise as "acceptedPriceRise", r.billed, r.challan_numbers as "challanNumbers",
            r.service_month as "serviceMonth"
     from runs r
     left join documents d on d.workspace_id = r.workspace_id and d.id = r.document_id
     where r.workspace_id = $1 and not r.archived and r.state <> 'could_not_finish'
     order by r.seq`,
    [ws],
  );
}

export interface PastDecision {
  runId: string;
  vendorName: string | null;
  invoiceNumber: string | null;
  total: Paise | null;
  outcome: Outcome;
  headline: RuleId | null;
  facts: Facts;
}

/** Past decisions with the facts they were based on, for testing a new policy. Sample history has no facts. */
export async function listPastDecisions(q: Query, ws: string): Promise<PastDecision[]> {
  return q<PastDecision>(
    `select r.id as "runId", v.name as "vendorName", r.invoice_number as "invoiceNumber", r.total,
            r.outcome, r.headline, r.facts
     from runs r
     left join vendors v on v.workspace_id = r.workspace_id and v.code = r.vendor_code
     where r.workspace_id = $1 and not r.archived and r.facts is not null
     order by r.seq`,
    [ws],
  );
}
