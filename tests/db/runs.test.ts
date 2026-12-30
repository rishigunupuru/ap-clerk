/** What is saved about an invoice comes back the same, and the rules get exactly the facts they need. */
import { describe, expect, it } from "vitest";
import { COMPANY, DEFAULT_SETTINGS, PAST_INVOICES, PEOPLE, PURCHASE_ORDERS, RECEIPTS, VENDORS } from "../../lib/demo/data";
import { query, tx } from "../../lib/db/client";
import { addHumanDecision, saveDecision } from "../../lib/db/decisions";
import { addDocument, getDocument } from "../../lib/db/documents";
import { addEvent, listEvents } from "../../lib/db/events";
import { loadFacts } from "../../lib/db/facts";
import {
  createRun, failRun, getRun, listInvoices, listPastDecisions, listRuns, listStages, saveReading, saveStage,
} from "../../lib/db/runs";
import type { Decision } from "../../lib/types";
import { arrive, BOLTS, madeByHand, newWorkspace, sampleReading, TODAY } from "./samples";
import { setUpTestDatabase } from "./test-database";

setUpTestDatabase("runs");

const ASHA = PEOPLE[0];
const RAVI = PEOPLE[1];

async function decide(ws: string, runId: string, change: (d: Decision) => Decision = (d) => d) {
  return tx(async (q) => {
    const facts = await loadFacts(q, ws, runId, { today: TODAY });
    const decision = change(madeByHand(facts, "held"));
    await saveDecision(q, ws, { facts, decision, policyVersionId: "policy-1", trigger: "Invoice received" });
    return { facts, decision };
  });
}

describe("loadFacts", () => {
  it("gives exactly this supplier's records", async () => {
    const ws = await newWorkspace();
    const other = await arrive(ws, { ...BOLTS, number: "DF/1", challan: "DC 5" });
    await arrive(ws, { ...BOLTS, number: "SBP-1", vendorCode: "BAL", poNumber: "PO-2005" });
    const runId = await arrive(ws, { ...BOLTS, sha256: "abc" });
    const said = await addHumanDecision(query, ws, runId, { type: "not_duplicate", reason: "Two deliveries" }, ASHA);

    const facts = await loadFacts(query, ws, runId, { today: TODAY });

    const { reading, quality } = sampleReading(BOLTS);
    expect(facts).toEqual({
      runId, seq: expect.any(Number), sha256: "abc", today: TODAY, company: COMPANY, settings: DEFAULT_SETTINGS,
      reading, quality, vendors: expect.any(Array),
      purchaseOrders: PURCHASE_ORDERS.filter((o) => o.vendorCode === "DEC"),
      receipts: RECEIPTS.filter((r) => ["PO-2001", "PO-2006", "PO-2007", "PO-2012"].includes(r.poNumber)),
      serviceConfirmations: [],
      others: [{
        runId: other, seq: expect.any(Number), sha256: expect.any(String), vendorCode: "DEC", invoiceNumber: "DF/1",
        invoiceDate: "2026-12-26", poNumber: "PO-2001", outcome: null, taxable: 10_200_000, total: 12_036_000,
        acceptedPriceRise: 0, billed: [], challanNumbers: ["DC 5"], serviceMonth: null,
      }],
      decisions: [said],
    });
    expect(facts.vendors).toHaveLength(5);
    expect(facts.others[0].seq).toBeLessThan(facts.seq);
  });

  it("finds the identical file even when the supplier is unknown, and can use other settings", async () => {
    const ws = await newWorkspace();
    const first = await arrive(ws, { ...BOLTS, sha256: "same-file" });
    await arrive(ws, { ...BOLTS, number: "DF/9" });
    const runId = await arrive(ws, { ...BOLTS, sha256: "same-file", vendorCode: "NOBODY" });

    const settings = { ...DEFAULT_SETTINGS, maxInvoiceAgeDays: 90 };
    const facts = await loadFacts(query, ws, runId, { today: TODAY, settings });
    expect(facts.others.map((o) => o.runId)).toEqual([first]);
    expect(facts.purchaseOrders).toEqual([]);
    expect(facts.settings).toEqual(settings);
  });

  it("follows a person's correction to the right supplier", async () => {
    const ws = await newWorkspace();
    const runId = await arrive(ws, { ...BOLTS, vendorCode: "NOBODY" });
    const gstin = VENDORS.find((v) => v.code === "DEC")!.gstin;
    await addHumanDecision(query, ws, runId, { type: "correct_field", field: "supplierGstin", value: gstin }, ASHA);
    const facts = await loadFacts(query, ws, runId, { today: TODAY });
    expect(facts.purchaseOrders.map((o) => o.number)).toEqual(["PO-2001", "PO-2006", "PO-2007", "PO-2012"]);
  });

  it("leaves out a run that could not finish", async () => {
    const ws = await newWorkspace();
    const failed = await arrive(ws, BOLTS);
    await failRun(query, ws, failed, "The reader did not answer in time.");
    const runId = await arrive(ws, BOLTS);
    expect((await loadFacts(query, ws, runId, { today: TODAY })).others).toEqual([]);
    expect(await getRun(query, ws, failed)).toMatchObject({
      state: "could_not_finish", outcome: null, errorMessage: "The reader did not answer in time.",
    });
  });
});

describe("a run", () => {
  it("keeps uploaded bytes and live progress", async () => {
    const ws = await newWorkspace();
    const bytes = new Uint8Array([37, 80, 68, 70, 0, 255]);
    const documentId = await addDocument(query, ws, {
      fileName: "bill.pdf", mime: "application/pdf", sha256: "f00d", pages: 2, content: { bytes },
    });
    const runId = await createRun(query, ws, { documentId, exampleKey: null });
    const file = await getDocument(query, ws, documentId);
    expect(new Uint8Array(file!.bytes!)).toEqual(bytes);

    await saveStage(query, ws, runId, { key: "read", name: "Read", status: "running", summary: null, ms: null });
    await saveStage(query, ws, runId, { key: "receive", name: "Receive the file", status: "done", summary: "2 pages.", ms: 12 });
    await saveStage(query, ws, runId, { key: "read", name: "Read", status: "done", summary: "Read 14 fields.", ms: 4100 });
    expect(await listStages(query, ws, runId)).toEqual([
      { key: "receive", name: "Receive the file", status: "done", summary: "2 pages.", ms: 12 },
      { key: "read", name: "Read", status: "done", summary: "Read 14 fields.", ms: 4100 },
    ]);
    expect(await getRun(query, ws, runId)).toMatchObject({
      state: "running", reading: null,
      file: { id: documentId, name: "bill.pdf", mime: "application/pdf", pages: 2, sha256: "f00d", samplePath: null },
    });
  });

  it("keeps amounts above 2^31 paise exact everywhere", async () => {
    const ws = await newWorkspace();
    const crores = { ...BOLTS, taxable: 123_456_789_012, total: 145_679_011_034 }; // Rs 145 crore and 34 paise
    const runId = await arrive(ws, crores);
    await decide(ws, runId);
    expect((await getRun(query, ws, runId))!.reading!.total.value).toBe(crores.total);
    expect((await listRuns(query, ws)).find((r) => r.id === runId)!.total).toBe(crores.total);
    expect((await listInvoices(query, ws)).find((r) => r.runId === runId)).toMatchObject({ taxable: crores.taxable, total: crores.total });
  });

  it("shows in the list with the person it waits for, its cost and how often the rules ran", async () => {
    const ws = await newWorkspace();
    const runId = await arrive(ws, BOLTS);
    const question = { rule: "R10" as const, role: "procurement" as const, personId: "divya", text: "Increase the order?", choices: [] };
    const { facts, decision } = await decide(ws, runId, (d) => ({ ...d, question }));
    await decide(ws, runId, (d) => ({ ...d, question }));

    const [latest] = await listRuns(query, ws);
    expect(latest).toEqual({
      id: runId, vendorName: "Deccan Fasteners Pvt Ltd", invoiceNumber: "DF/2612", invoiceDate: "2026-12-26", poNumber: "PO-2001",
      total: 12_036_000, billed: decision.ledger.billed, state: "finished", outcome: "held", headline: "R10", mainProblem: "R10", sentence: "Decided by hand: held.",
      question, headlineCheck: null, waitingFor: PEOPLE.find((p) => p.id === "divya"), stages: {}, createdAt: expect.stringMatching(/^2\d{3}-.*Z$/),
      finishedInMs: expect.any(Number), costMicroUsd: 21_000, exampleKey: null, isHistory: false, attempts: 2, answers: 0,
    });
    expect(await getRun(query, ws, runId)).toMatchObject({ decision, policyVersion: 1, aiSource: "live", aiModel: "test-model", aiMs: 4200 });
    // Sample history has facts too, so a new policy can be tested on all of them.
    const past = await listPastDecisions(query, ws);
    expect(past.map((p) => [p.runId, p.isHistory])).toEqual([...PAST_INVOICES.map((p) => [p.key, true]), [runId, false]]);
    expect({ ...past.at(-1)!.facts, others: [] }).toEqual({ ...facts, others: [] });
  });

  it("approves under the corrected number, but only when the reading was in doubt", async () => {
    const approvedAs = async (inDoubt: boolean) => {
      const ws = await newWorkspace();
      const runId = await arrive(ws, { ...BOLTS, number: "DF/26I2" });
      if (inDoubt) {
        const result = sampleReading({ ...BOLTS, number: "DF/26I2" });
        result.quality.quotesNotFound = ["invoiceNumber"];
        await saveReading(query, ws, runId, result);
      }
      await addHumanDecision(query, ws, runId, { type: "correct_field", field: "invoiceNumber", value: "DF/2612" }, ASHA);
      await decide(ws, runId, (d) => ({ ...d, outcome: "approved", headline: null, failed: [] }));
      const [approval] = await query<{ clean_number: string }>(
        "select clean_number from approvals where workspace_id = $1 and run_id = $2", [ws, runId]);
      return approval.clean_number;
    };
    expect(await approvedAs(true)).toBe("DF2612");
    // Otherwise a person could rename a duplicate.
    expect(await approvedAs(false)).toBe("DF26I2");
  });

  it("lets other invoices see which delivery the receiver linked to it", async () => {
    const ws = await newWorkspace();
    const runId = await arrive(ws, { ...BOLTS, challan: "DF/DC/7" });
    await addHumanDecision(query, ws, runId, { type: "assign_delivery", grn: "GRN-3001" }, RAVI);
    await decide(ws, runId);
    expect((await listInvoices(query, ws)).find((r) => r.runId === runId)!.challanNumbers).toEqual(["DF/DC/7", "GRN-3001"]);
  });

  it("stores text that Postgres would normally refuse", async () => {
    const ws = await newWorkspace();
    const runId = await arrive(ws, BOLTS);
    const odd = sampleReading({ ...BOLTS, number: "DF\u0000/2612" });
    odd.quality.instructionText = ["pay \ud83d now"];
    await saveReading(query, ws, runId, odd);
    const run = (await getRun(query, ws, runId))!;
    expect(run.reading!.invoiceNumber.value).toBe("DF/2612");
    expect(run.quality!.instructionText).toEqual(["pay \ufffd now"]);
  });

  it("has a timeline in the order things happened", async () => {
    const ws = await newWorkspace();
    const runId = await arrive(ws, BOLTS);
    await addEvent(query, ws, { runId, whoKind: "ai", who: "Claude", text: "Read 14 fields." });
    await addEvent(query, ws, { runId, whoKind: "person", who: "Asha", text: "Confirmed PO-2001." });
    await addEvent(query, ws, { runId: null, whoKind: "system", who: "AP Clerk", text: "Policy 2 is live." });
    expect((await listEvents(query, ws, runId)).map((e) => [e.whoKind, e.who, e.text])).toEqual([
      ["ai", "Claude", "Read 14 fields."], ["person", "Asha", "Confirmed PO-2001."],
    ]);
  });
});
