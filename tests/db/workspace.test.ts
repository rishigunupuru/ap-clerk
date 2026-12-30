/** Each visitor has a private copy, can start it again, and can start one example again without touching the rest. */
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { PAST_INVOICES, PURCHASE_ORDERS, RECEIPTS, SERVICE_CONFIRMATIONS, VENDORS } from "../../lib/demo/data";
import { query, tx } from "../../lib/db/client";
import { addHumanDecision, saveDecision } from "../../lib/db/decisions";
import { getDocument } from "../../lib/db/documents";
import { addEvent, listEvents } from "../../lib/db/events";
import { loadFacts } from "../../lib/db/facts";
import { addOrderIncrease, listOrders } from "../../lib/db/orders";
import { addReceipt, addServiceConfirmation, listReceipts, listServiceConfirmations, nextGrn } from "../../lib/db/receipts";
import { getRun, listRuns } from "../../lib/db/runs";
import { reserve, spentByPool } from "../../lib/db/spend";
import { addBankChange, listVendors } from "../../lib/db/vendors";
import {
  clearExample, countNewVisitors, createWorkspace, deleteOldWorkspaces, findWorkspace, resetWorkspace, setWorkspacePool,
} from "../../lib/db/workspace";
import { arrive, BOLTS, madeByHand, newWorkspace, TODAY, type SampleInvoice } from "./samples";
import { setUpTestDatabase } from "./test-database";

setUpTestDatabase("workspace");

const TABLES = [
  "vendors", "purchase_orders", "po_lines", "receipts", "receipt_lines", "service_confirmations", "documents",
  "policy_versions", "runs", "run_stages", "attempts", "decisions", "approvals", "po_changes", "vendor_changes", "events",
];

/** Every row of a workspace, exactly as stored. */
async function everyRow(ws: string): Promise<Record<string, unknown[]>> {
  const rows: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    rows[table] = await query(`select to_jsonb(t) as row from ${table} t where workspace_id = $1 order by to_jsonb(t)::text`, [ws]);
  }
  return rows;
}

const byKey = <T>(rows: T[], key: (row: T) => string) => [...rows].sort((a, b) => key(a).localeCompare(key(b)));

async function expectSampleRecords(ws: string): Promise<void> {
  expect(await listVendors(query, ws)).toEqual(byKey(VENDORS, (v) => v.code));
  expect(await listOrders(query, ws)).toEqual(PURCHASE_ORDERS);
  expect(await listReceipts(query, ws)).toEqual(RECEIPTS);
  expect(await listServiceConfirmations(query, ws)).toEqual(byKey(SERVICE_CONFIRMATIONS, (c) => c.poNumber + c.month));
}

/** Does one of everything a visitor can do, all of it from one invoice. */
async function useEverything(ws: string, invoice: SampleInvoice): Promise<string> {
  const runId = await arrive(ws, invoice);
  await tx(async (q) => {
    const grn = await nextGrn(q, ws);
    await addReceipt(q, ws, {
      grn, poNumber: invoice.poNumber, challanNo: "DC/7", receivedOn: TODAY, recordedBy: "Ravi",
      lines: [{ lineNo: 1, unit: "box", challanQty: 5, acceptedQty: 5, rejectedQty: 0 }],
    });
    await addServiceConfirmation(q, ws, { poNumber: invoice.poNumber, month: "2027-01", amount: 5_000, confirmedBy: "Meera" });
    await addOrderIncrease(q, ws, {
      runId, poNumber: invoice.poNumber, amount: 700_000, requestedBy: "divya", approvedBy: "farhan", reason: null,
    });
    await addBankChange(q, ws, {
      runId, vendorCode: invoice.vendorCode, bankAccount: "999", ifsc: "DEMO0000999",
      requestedBy: "asha", approvedBy: "farhan", reason: "Called the supplier",
    });
    await addHumanDecision(q, ws, runId, { type: "accept_age" }, { id: "asha", name: "Asha", role: "ap_reviewer", title: "AP reviewer" });
    await addEvent(q, ws, { runId, whoKind: "rule", who: "Rules", text: "Approved for payment." });
    const facts = await loadFacts(q, ws, runId, { today: TODAY });
    const result = await saveDecision(q, ws, {
      facts, decision: madeByHand(facts, "approved"), policyVersionId: "policy-1", trigger: "Invoice received",
    });
    expect(result).toEqual({ saved: true, attempt: 1 });
  });
  return runId;
}

describe("a new workspace", () => {
  it("is an exact copy of the demo company", async () => {
    const ws = await newWorkspace();
    await expectSampleRecords(ws);

    const past = await listRuns(query, ws);
    expect(past.map((run) => run.id).sort()).toEqual(PAST_INVOICES.map((p) => p.key));
    expect(past.every((run) => run.isHistory && run.state === "finished" && run.outcome === "approved")).toBe(true);
    expect(past.find((run) => run.id === "past-5")).toMatchObject({
      vendorName: "Kaveri Infotech Pvt Ltd", invoiceNumber: "INV-1987", total: 73_160_000,
      sentence: "Approved for payment on 12 Dec 2026, before this demo began.", waitingFor: null, finishedInMs: null,
    });
    expect(await query("select clean_number, financial_year, run_id from approvals where workspace_id = $1 and vendor_code = 'KAV'", [ws]))
      .toEqual([{ clean_number: "INV1987", financial_year: "2026-27", run_id: "past-5" }]);
  });

  it("is made once when a visitor's first two requests arrive together", async () => {
    const id = randomUUID();
    expect(await findWorkspace(id)).toBeNull();
    await Promise.all([createWorkspace(id, "visitor", "public"), createWorkspace(id, "visitor", "public")]);
    expect(await findWorkspace(id)).toEqual({ id, kind: "visitor", pool: "public" });
    await expectSampleRecords(id);

    await setWorkspacePool(id, "reviewer");
    expect((await findWorkspace(id))!.pool).toBe("reviewer");
  });
});

describe("two visitors", () => {
  let a: string, b: string, runOfA: string;
  beforeAll(async () => {
    [a, b] = [await newWorkspace(), await newWorkspace()];
    runOfA = await arrive(a, BOLTS);
  });

  it("one can't read the other's rows", async () => {
    const file = (await getRun(query, a, runOfA))!.file!;
    expect(await getDocument(query, a, file.id)).not.toBeNull();

    expect(await getRun(query, b, runOfA)).toBeNull();
    expect(await getDocument(query, b, file.id)).toBeNull();
    expect((await listRuns(query, b)).map((run) => run.id)).not.toContain(runOfA);
    await expect(loadFacts(query, b, runOfA, { today: TODAY })).rejects.toThrow("has not been read");
  });

  it("one can't change the other's rows", async () => {
    const before = await everyRow(a);
    const facts = await loadFacts(query, a, runOfA, { today: TODAY });

    await expect(tx((q) => saveDecision(q, b, {
      facts, decision: madeByHand(facts, "approved"), policyVersionId: "policy-1", trigger: "Someone else",
    }))).rejects.toThrow("No such run in this workspace");
    await expect(addEvent(query, b, { runId: runOfA, whoKind: "person", who: "B", text: "Hello" })).rejects.toThrow("foreign key");
    await expect(addHumanDecision(query, b, runOfA, { type: "accept_age" }, { id: "asha", name: "Asha", role: "ap_reviewer", title: "" }))
      .rejects.toThrow("foreign key");
    // B does everything in its own copy, on the same order and with the same invoice number.
    await useEverything(b, BOLTS);
    await clearExample(query, b, "clean", ["PO-2001"]);
    await resetWorkspace(b);

    expect(await everyRow(a)).toEqual(before);
    expect(await listEvents(query, a, runOfA)).toEqual([]);
  });
});

it("resetting gives back the demo company and keeps the spending", async () => {
  const ws = await newWorkspace();
  const runId = await useEverything(ws, BOLTS);
  expect(await listReceipts(query, ws)).not.toEqual(RECEIPTS);
  await reserve("testing", ws, 1_000);
  const spent = await spentByPool();

  await resetWorkspace(ws);

  await expectSampleRecords(ws);
  expect(await getRun(query, ws, runId)).toBeNull();
  expect(await listRuns(query, ws)).toHaveLength(PAST_INVOICES.length);
  expect(await query("select kind, pool from workspaces where id = $1", [ws])).toEqual([{ kind: "test", pool: "testing" }]);
  expect(await spentByPool()).toEqual(spent);
});

describe("starting an example again", () => {
  it("puts its orders and supplier back exactly as they were", async () => {
    const ws = await newWorkspace();
    const before = await everyRow(ws);
    const runId = await useEverything(ws, { ...BOLTS, exampleKey: "clean" });
    expect((await listOrders(query, ws)).find((o) => o.number === "PO-2001")!.value).toBe(10_200_000 + 700_000);
    expect((await listVendors(query, ws)).find((v) => v.code === "DEC")!.bankAccount).toBe("999");

    await clearExample(query, ws, "clean", ["PO-2001"]);

    await expectSampleRecords(ws);
    const after = await everyRow(ws);
    for (const table of ["vendors", "purchase_orders", "po_lines", "receipts", "receipt_lines", "service_confirmations",
      "approvals", "po_changes", "vendor_changes", "policy_versions"]) {
      expect(after[table], table).toEqual(before[table]);
    }
    expect((await getRun(query, ws, runId))!.archived).toBe(true);
    expect(await listRuns(query, ws)).toHaveLength(PAST_INVOICES.length);

    // The same invoice can now be approved again, and the earlier copy is not in its facts.
    const again = await arrive(ws, { ...BOLTS, exampleKey: "clean" });
    const facts = await loadFacts(query, ws, again, { today: TODAY });
    expect(facts.others).toEqual([]);
    expect(await tx((q) => saveDecision(q, ws, {
      facts, decision: madeByHand(facts, "approved"), policyVersionId: "policy-1", trigger: "Invoice received",
    }))).toEqual({ saved: true, attempt: 1 });
  });

  it("leaves other orders and other invoices alone", async () => {
    const ws = await newWorkspace();
    const nuts = { ...BOLTS, number: "DF/2700", vendorCode: "BAL", poNumber: "PO-2005", exampleKey: "bank" };
    const runId = await useEverything(ws, nuts);
    const before = await everyRow(ws);

    await clearExample(query, ws, "clean", ["PO-2001"]);

    expect(await everyRow(ws)).toEqual(before);
    expect((await getRun(query, ws, runId))!.archived).toBe(false);
  });

  it("stops a run that was still going from being approved afterwards", async () => {
    const ws = await newWorkspace();
    const runId = await arrive(ws, { ...BOLTS, exampleKey: "clean" });
    const facts = await loadFacts(query, ws, runId, { today: TODAY });

    await clearExample(query, ws, "clean", ["PO-2001"]);

    expect(await tx((q) => saveDecision(q, ws, {
      facts, decision: madeByHand(facts, "approved"), policyVersionId: "policy-1", trigger: "Invoice received",
    }))).toEqual({ saved: false, reason: "archived" });
    expect(await query("select 1 from approvals where workspace_id = $1 and run_id = $2", [ws, runId])).toEqual([]);
  });
});

it("deletes workspaces that nobody has used for a week, and after a day those that were only looked at once", async () => {
  const ids = { old: await newWorkspace(), stillUsed: await newWorkspace(), onlySeen: await newWorkspace(), worked: await newWorkspace(), fresh: await newWorkspace() };
  const age = (id: string, created: string, used: string) =>
    query("update workspaces set created_at = now() - $2::interval, last_used_at = now() - $3::interval where id = $1", [id, created, used]);
  await age(ids.old, "9 days", "8 days");
  await age(ids.stillUsed, "9 days", "8 days");
  await age(ids.onlySeen, "25 hours", "25 hours");
  await age(ids.worked, "25 hours", "25 hours");
  await arrive(ids.old, BOLTS);
  // Opening a page after a while counts as use, and so does sending anything at all.
  await findWorkspace(ids.stillUsed);
  await query("update workspaces set last_used_at = created_at where id = $1", [ids.fresh]);
  await findWorkspace(ids.fresh, true);
  await age(ids.worked, "25 hours", "24 hours 59 minutes");

  expect(await deleteOldWorkspaces()).toBe(2);

  const left = await query<{ id: string }>("select id from workspaces where id = any($1)", [Object.values(ids)]);
  expect(left.map((w) => w.id).sort()).toEqual([ids.stillUsed, ids.worked, ids.fresh].sort());
  for (const [table, rows] of Object.entries(await everyRow(ids.old))) expect(rows, table).toEqual([]);
});

it("counts new public visitors of the last hour, and a reset is not a new visitor", async () => {
  const before = await countNewVisitors();
  const [visitor, invited] = [randomUUID(), randomUUID()];
  await createWorkspace(visitor, "visitor", "public");
  await createWorkspace(invited, "visitor", "reviewer");
  expect(await countNewVisitors()).toBe(before + 1);
  await query("update workspaces set created_at = now() - interval '2 hours' where id = $1", [visitor]);
  await resetWorkspace(visitor);
  expect(await countNewVisitors()).toBe(before);
});
