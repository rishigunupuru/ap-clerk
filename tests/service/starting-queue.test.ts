/** The queue a new visitor finds: nine real invoices, decided exactly as if the visitor had just run them. */
import { expect, it } from "vitest";
import { query } from "@/lib/db/client";
import { listAttempts } from "@/lib/db/decisions";
import { listEvents } from "@/lib/db/events";
import { getRun, listStages } from "@/lib/db/runs";
import { EXAMPLES } from "@/lib/demo/examples";
import saved from "@/lib/demo/saved-readings.json";
import type { DashboardView } from "@/lib/views";
import { setUpServiceDatabase, setUpTestReader } from "../support/setup";
import { delivery, Visitor } from "../support/visitor";

setUpServiceDatabase("starting_queue");
setUpTestReader();

const FILES = EXAMPLES.flatMap((example) => example.files);
const idOf = (specKey: string) => `start-${specKey}`;
const outcomes = async (visitor: Visitor) => {
  const { invoices } = await visitor.get<DashboardView>("/api/dashboard");
  return Object.fromEntries(invoices.map((run) => [run.invoiceNumber, [run.outcome, run.headline]]));
};
const AT_THE_START = {
  "NOS-360": ["needs_review", "R7s"], "SBP-801": ["held", "R9"], "SBP-802": ["held", "R9"], "SBP-803": ["held", "R11"],
  "INV 1987": ["blocked", "R6"], "CFS/083": ["held", "R10"], "NOS-355": ["held", "R9"], "SBP-774": ["held", "R11"], "DF/2612": ["approved", null],
};

it("a new visitor finds all nine, also when their first two requests arrive together", async () => {
  const visitor = new Visitor("examples");
  const [first, second] = await Promise.all([outcomes(visitor), outcomes(visitor)]);
  expect(first).toEqual(AT_THE_START);
  expect(second).toEqual(first);
});

it("every invoice is stored just as if the visitor had run it", async () => {
  const [visitor, runner] = [new Visitor("examples"), new Visitor()];
  await visitor.get("/api/dashboard"); // Makes the copy
  for (const example of EXAMPLES) {
    const ran = await runner.example(example.key);
    for (const [i, file] of example.files.entries()) {
      const id = idOf(file.specKey);
      const [queued, live] = [(await getRun(query, visitor.id, id))!, (await getRun(query, runner.id, ran[i].id))!];
      expect(queued.decision, file.name).toEqual(live.decision);
      expect({ ...queued.file, id: null }).toEqual({ ...live.file, id: null });
      const flat = `select outcome, headline, sentence, vendor_code, invoice_number, invoice_date, po_number, taxable, total, accepted_price_rise, billed,
        challan_numbers, service_month, policy_version_id, example_key, state, is_history, archived from runs where workspace_id = $1 and id = $2`;
      expect(await query(flat, [visitor.id, id])).toEqual(await query(flat, [runner.id, ran[i].id]));

      const steps = async (ws: string, run: string) => (await listStages(query, ws, run)).map(({ key, name, status, summary }) => ({ key, name, status, summary }));
      expect(await steps(visitor.id, id)).toEqual(await steps(runner.id, ran[i].id));
      const checks = async (ws: string, run: string) => (await listAttempts(query, ws, run)).map((attempt) => ({ ...attempt, at: null }));
      expect(await checks(visitor.id, id)).toEqual(await checks(runner.id, ran[i].id));
      const whoDid = async (ws: string, run: string) => (await listEvents(query, ws, run)).map((event) => event.who);
      expect(await whoDid(visitor.id, id)).toEqual(await whoDid(runner.id, ran[i].id));
    }
  }
  const approvals = "select vendor_code, clean_number, financial_year from approvals where workspace_id = $1 order by 1, 2";
  expect(await query(approvals, [visitor.id])).toEqual(await query(approvals, [runner.id]));
});

it("times and costs are the ones of the real readings", async () => {
  const visitor = new Visitor("examples");
  await visitor.get("/api/dashboard"); // Makes the copy
  for (const file of FILES) {
    const id = idOf(file.specKey);
    const { sha256 } = (await getRun(query, visitor.id, id))!.file!;
    const { usage } = (saved as Record<string, { usage: { ms: number; costMicroUsd: number }[] }>)[sha256];
    const run = await visitor.run(id);
    expect(run.ai).toMatchObject({ source: "saved", readings: usage.length, costMicroUsd: usage.reduce((sum, one) => sum + one.costMicroUsd, 0) });
    const slowest = Math.max(...usage.map((one) => one.ms));
    expect([run.stages[1].ms, run.ai!.ms], "two readings of a scan run at the same time").toEqual([slowest, slowest]);
    const [{ total }] = await query<{ total: number }>("select finished_in_ms as total from runs where workspace_id = $1 and id = $2", [visitor.id, id]);
    expect(total).toBe(run.stages[0].ms! + slowest + run.stages.slice(2).reduce((sum, stage) => sum + stage.ms!, 0));
    expect(run.timeline[1].text).toContain("the saved reading is used here");
  }
});

it("checking them again changes nothing, so the queue is what the rules say", async () => {
  const visitor = new Visitor("examples");
  for (const file of FILES) {
    await visitor.post(`/api/runs/${idOf(file.specKey)}/recheck`);
    expect((await visitor.run(idOf(file.specKey))).attempts, file.name).toHaveLength(1);
  }
});

it("people can answer them like any other invoice", async () => {
  const visitor = new Visitor("examples");
  expect((await visitor.act("start-messy", { type: "confirm_po", poNumber: "PO-2011" })).run.outcome).toBe("approved");
  const { changed, invoices } = await visitor.deliver(delivery("PO-2015", 10_000));
  expect(changed.map((one) => [one.invoiceNumber, one.after])).toEqual([["SBP-801", "approved"], ["SBP-802", "approved"]]);
  expect(invoices.map((one) => [one.invoiceNumber, one.before, one.after])).toEqual([
    ["SBP-801", "held", "approved"], ["SBP-802", "held", "approved"], ["SBP-803", "held", "held"],
  ]);
});

it("running an example replaces its own invoices, and a reset brings the first queue back", async () => {
  const visitor = new Visitor("examples");
  const [run] = await visitor.example("clean");
  expect(run).toMatchObject({ outcome: "approved", duplicateOf: null });
  const after = await visitor.get<DashboardView>("/api/dashboard");
  expect(after.invoices).toHaveLength(9);
  expect(after.invoices.map((one) => one.id)).not.toContain("start-clean");
  expect((await visitor.send("GET", "/api/runs/start-clean")).status).toBe(404);

  await visitor.post("/api/reset");
  expect(await outcomes(visitor)).toEqual(AT_THE_START);
  expect((await visitor.run("start-clean")).outcome).toBe("approved");
});

it("the sample file sent by hand is caught as the identical file", async () => {
  const visitor = new Visitor("examples");
  const file = await visitor.send("GET", "/api/runs/start-short/file");
  const copy = await visitor.upload(new Uint8Array(await file.arrayBuffer()));
  expect(copy).toMatchObject({ outcome: "blocked", duplicateOf: { runId: "start-short", invoiceNumber: "NOS-355", outcome: "held", approvedAt: null, isHistory: false } });
});
