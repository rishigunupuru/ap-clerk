/** A private copy of the demo company: creating it, starting it again, and clearing old ones away. */
import { DEFAULT_SETTINGS, PAST_INVOICES, PURCHASE_ORDERS, RECEIPTS, SERVICE_CONFIRMATIONS, VENDORS } from "../demo/data";
import { pastFacts } from "../demo/past-facts";
import { dateText } from "../rules/words";
import { cleanNumber, financialYear } from "../text";
import { type Query, query, tx } from "./client";
import { insertRows } from "./insert-rows";
import { ensureSchema } from "./schema";
import type { SpendingPool } from "./spend";
import { addStartingQueue, type QueuedInvoice } from "./starting-queue";

export interface Workspace {
  id: string;
  kind: "visitor" | "test";
  pool: SpendingPool;
}

const FIRST_POLICY = "policy-1";

/** Does nothing if the workspace is already there, so two first requests at once are safe. */
export async function createWorkspace(id: string, kind: Workspace["kind"], pool: SpendingPool, queue: QueuedInvoice[] = []): Promise<void> {
  await ensureSchema();
  await tx((q) => insertWorkspace(q, { id, kind, pool }, queue));
}

/** Also notes that the workspace is still in use: at once when the visitor does something, or once an hour when they only look. */
export async function findWorkspace(id: string, isDoing = false): Promise<Workspace | null> {
  await ensureSchema();
  const [workspace] = await query<Workspace>(
    `with used as (update workspaces set last_used_at = now() where id = $1 and ($2 or last_used_at < now() - interval '1 hour'))
     select id, kind, pool from workspaces where id = $1`,
    [id, isDoing],
  );
  return workspace ?? null;
}

/** Visitors without a private link whose copy was made in the last hour. */
export async function countNewVisitors(): Promise<number> {
  const [{ count }] = await query<{ count: number }>("select count(*) from workspaces where pool = 'public' and created_at > now() - interval '1 hour'");
  return count;
}

/** Whoever else wants to change the same thing in this workspace waits until this transaction ends. */
export async function lockWorkspace(q: Query, id: string): Promise<void> {
  await q("select 1 from workspaces where id = $1 for no key update", [id]);
}

/** Used when a visitor opens a private link that has its own budget. */
export async function setWorkspacePool(id: string, pool: SpendingPool): Promise<void> {
  await query("update workspaces set pool = $2 where id = $1", [id, pool]);
}

/** Throws away everything the visitor did and copies the demo company again. Their AI spending still counts. */
export async function resetWorkspace(id: string, queue: QueuedInvoice[] = []): Promise<void> {
  await tx(async (q) => {
    const [old] = await q<Workspace & { createdAt: string }>("delete from workspaces where id = $1 returning id, kind, pool, created_at as \"createdAt\"", [id]);
    if (!old) return;
    await insertWorkspace(q, old, queue);
    // Still the same visitor, so this doesn't count as a new one.
    await q("update workspaces set created_at = $2 where id = $1", [id, old.createdAt]);
  });
}

/**
 * Makes an example start fresh: its earlier runs are archived, and everything visitors added to its orders
 * (or to those orders' suppliers) is removed. The sample rows were never changed, so nothing needs restoring.
 */
export async function clearExample(q: Query, ws: string, exampleKey: string, poNumbers: string[]): Promise<void> {
  // Same first lock as a decision, so a decision in progress finishes before we clear up after it.
  const vendors = await q<{ code: string }>(
    `select code from vendors where workspace_id = $1
       and code in (select vendor_code from purchase_orders where workspace_id = $1 and number = any($2))
     order by code for no key update`,
    [ws, poNumbers],
  );
  const archived = await q<{ id: string }>(
    "update runs set archived = true where workspace_id = $1 and example_key = $2 and not archived returning id",
    [ws, exampleKey],
  );
  const runIds = archived.map((run) => run.id);
  const vendorCodes = vendors.map((vendor) => vendor.code);

  await q("delete from approvals where workspace_id = $1 and run_id = any($2)", [ws, runIds]);
  await q("delete from po_changes where workspace_id = $1 and (run_id = any($2) or po_number = any($3))", [ws, runIds, poNumbers]);
  await q("delete from vendor_changes where workspace_id = $1 and (run_id = any($2) or vendor_code = any($3))", [ws, runIds, vendorCodes]);
  await q("delete from receipts where workspace_id = $1 and po_number = any($2) and not is_seed", [ws, poNumbers]);
  await q("delete from service_confirmations where workspace_id = $1 and po_number = any($2) and not is_seed", [ws, poNumbers]);
}

const KEEP_DAYS = 7;
/** For a visitor who only had a look, did nothing and didn't come back within the day. */
const KEEP_UNUSED_DAYS = 1;

/** Deletes copies that nobody needs any more, with their files, and returns how many. A few at a time, because a visitor is waiting. */
export async function deleteOldWorkspaces(): Promise<number> {
  const deleted = await query(
    `delete from workspaces where id in (
       select id from workspaces
       where last_used_at < now() - make_interval(days => $1)
          or (last_used_at < now() - make_interval(days => $2) and last_used_at = created_at)
       order by last_used_at limit 5 for update skip locked)
     returning id`,
    [KEEP_DAYS, KEEP_UNUSED_DAYS],
  );
  return deleted.length;
}

// ---------------------------------------------------------------- copying the demo company

async function insertWorkspace(q: Query, workspace: Workspace, queue: QueuedInvoice[]): Promise<void> {
  const added = await q("insert into workspaces (id, kind, pool) values ($1, $2, $3) on conflict do nothing returning id",
    [workspace.id, workspace.kind, workspace.pool]);
  if (added.length === 0) return;
  await copyDemoCompany(q, workspace.id);
  await addStartingQueue(q, workspace.id, FIRST_POLICY, queue);
}

/** One statement per table. */
async function copyDemoCompany(q: Query, ws: string): Promise<void> {
  await insertRows(q, "vendors",
    ["workspace_id", "code", "name", "aliases", "address", "gstin", "state_code", "bank_account", "ifsc", "phone_on_file", "approved"],
    VENDORS.map((v) => [ws, v.code, v.name, v.aliases, v.address, v.gstin, v.stateCode, v.bankAccount, v.ifsc, v.phoneOnFile, v.approved]));

  await insertRows(q, "purchase_orders",
    ["workspace_id", "number", "vendor_code", "kind", "title", "value", "status", "created_on"],
    PURCHASE_ORDERS.map((o) => [ws, o.number, o.vendorCode, o.kind, o.title, o.value, o.status, o.createdOn]));

  await insertRows(q, "po_lines",
    ["workspace_id", "po_number", "line_no", "item_code", "description", "hsn", "unit", "qty", "unit_price", "gst_rate"],
    PURCHASE_ORDERS.flatMap((o) => o.lines.map((l) =>
      [ws, o.number, l.lineNo, l.itemCode, l.description, l.hsn, l.unit, l.qty, l.unitPrice, l.gstRate])));

  await insertRows(q, "receipts",
    ["workspace_id", "grn", "po_number", "challan_no", "clean_challan", "received_on", "recorded_by", "is_seed"],
    RECEIPTS.map((r) => [ws, r.grn, r.poNumber, r.challanNo, cleanNumber(r.challanNo) || null, r.receivedOn, r.recordedBy, true]));

  await insertRows(q, "receipt_lines",
    ["workspace_id", "grn", "line_no", "unit", "challan_qty", "accepted_qty", "rejected_qty"],
    RECEIPTS.flatMap((r) => r.lines.map((l) => [ws, r.grn, l.lineNo, l.unit, l.challanQty, l.acceptedQty, l.rejectedQty])));

  await insertRows(q, "service_confirmations",
    ["workspace_id", "po_number", "month", "amount", "confirmed_by", "is_seed"],
    SERVICE_CONFIRMATIONS.map((c) => [ws, c.poNumber, c.month, c.amount, c.confirmedBy, true]));

  const allDefault = Object.fromEntries(Object.keys(DEFAULT_SETTINGS).map((setting) => [setting, "default"]));
  await insertRows(q, "policy_versions",
    ["workspace_id", "id", "version", "status", "settings", "set_by", "sentences", "source_text"],
    [[ws, FIRST_POLICY, 1, "live", JSON.stringify(DEFAULT_SETTINGS), JSON.stringify(allDefault), "[]", ""]]);

  // Invoices approved before the demo starts. They have no file to open, only the figures, and the facts for testing a policy.
  await insertRows(q, "runs",
    ["workspace_id", "id", "is_history", "state", "outcome", "sentence", "vendor_code", "invoice_number", "invoice_date",
      "po_number", "taxable", "total", "billed", "service_month", "facts", "policy_version_id", "created_at"],
    PAST_INVOICES.map((p) => [ws, p.key, true, "finished", "approved",
      `Approved for payment on ${dateText(p.approvedOn)}, before this demo began.`, p.vendorCode, p.number, p.date,
      p.poNumber, p.taxable, p.total, JSON.stringify(p.billed), p.serviceMonth, JSON.stringify(pastFacts(p)), FIRST_POLICY, p.approvedOn]));

  await insertRows(q, "approvals",
    ["workspace_id", "vendor_code", "clean_number", "financial_year", "run_id", "approved_at"],
    PAST_INVOICES.map((p) => [ws, p.vendorCode, cleanNumber(p.number), financialYear(p.date), p.key, p.approvedOn]));
}
