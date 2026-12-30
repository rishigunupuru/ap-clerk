/** Creating the tables when many functions start at the same moment, and what the tables themselves refuse. */
import { expect, it, vi } from "vitest";
import { query } from "../../lib/db/client";
import { newWorkspace } from "./samples";
import { setUpTestDatabase } from "./test-database";

setUpTestDatabase("schema");

it("creates everything once when five functions start together", async () => {
  // Each import is a fresh copy of the file, like five separate functions starting cold.
  const functions = [];
  for (let i = 0; i < 5; i++) {
    vi.resetModules();
    functions.push(await import("../../lib/db/schema"));
  }
  await Promise.all(functions.map((f) => f.ensureSchema()));

  expect(await query("select steps_done from schema_version")).toEqual([{ steps_done: 3 }]);
  const tables = await query<{ name: string }>(
    "select table_name as name from information_schema.tables where table_schema = current_schema()");
  expect(tables.map((t) => t.name).sort()).toEqual([
    "approvals", "attempts", "decisions", "documents", "events", "po_changes", "po_lines", "policy_versions",
    "purchase_orders", "receipt_lines", "receipts", "run_stages", "runs", "schema_version", "service_confirmations",
    "spend", "vendor_changes", "vendors", "workspaces",
  ]);
});

it("brings a database from the first version up to date without losing anything", async () => {
  const ws = await newWorkspace();
  // Back to how the first version left it.
  await query("alter table policy_versions drop column ai_source");
  await query("alter table workspaces drop column last_used_at");
  await query("create index on workspaces (created_at)");
  await query("update schema_version set steps_done = 1");

  vi.resetModules();
  await (await import("../../lib/db/schema")).ensureSchema();

  expect(await query("select steps_done from schema_version")).toEqual([{ steps_done: 3 }]);
  expect(await query("select last_used_at > now() - interval '1 minute' as recent from workspaces where id = $1", [ws])).toEqual([{ recent: true }]);
  expect(await query("select count(*) from runs where workspace_id = $1", [ws])).toEqual([{ count: 5 }]);
});

it("refuses rows that would break a promise", async () => {
  const ws = await newWorkspace();
  const refuses = async (sql: string, rule: string) => expect(query(sql, [ws])).rejects.toThrow(rule);

  await refuses(`insert into po_changes (workspace_id, po_number, run_id, amount, requested_by, approved_by)
    values ($1, 'PO-2001', 'past-1', 100, 'divya', 'divya')`, "po_changes_check");
  await refuses(`insert into vendor_changes (workspace_id, vendor_code, run_id, old_bank_account, old_ifsc,
    new_bank_account, new_ifsc, requested_by, approved_by) values ($1, 'DEC', 'past-1', '1', '1', '2', '2', 'asha', 'asha')`,
    "vendor_changes_check");
  await refuses("update runs set outcome = 'paid' where workspace_id = $1", "runs_outcome_check");
  await refuses("update runs set outcome = null where workspace_id = $1", "runs_check");
  await refuses("update runs set vendor_code = 'NOBODY' where workspace_id = $1", "runs_workspace_id_vendor_code_fkey");
  await refuses(`insert into approvals (workspace_id, vendor_code, clean_number, financial_year, run_id)
    values ($1, 'KAV', 'INV1987', '2026-27', 'past-1')`, "approvals_pkey");
});
