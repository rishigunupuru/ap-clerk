/** A delivery can't be recorded twice. A month of service can be confirmed in parts. */
import { expect, it } from "vitest";
import { query, tx } from "../../lib/db/client";
import { addReceipt, addServiceConfirmation, listReceipts, listServiceConfirmations, nextGrn } from "../../lib/db/receipts";
import type { Receipt } from "../../lib/types";
import { newWorkspace, TODAY } from "./samples";
import { setUpTestDatabase } from "./test-database";

setUpTestDatabase("receipts");

const delivery = (grn: string, challanNo: string | null, poNumber = "PO-2015"): Receipt => ({
  grn, poNumber, challanNo, receivedOn: TODAY, recordedBy: "Ravi",
  lines: [{ lineNo: 1, unit: "piece", challanQty: 10_000, acceptedQty: 9_990.5, rejectedQty: 9.5 }],
});
const record = (ws: string, receipt: Receipt) => tx((q) => addReceipt(q, ws, receipt));

it("stores a delivery exactly as recorded", async () => {
  const ws = await newWorkspace();
  expect(await record(ws, delivery("GRN-3101", "SBP/DC/9"))).toEqual({ added: true });
  expect((await listReceipts(query, ws)).at(-1)).toEqual(delivery("GRN-3101", "SBP/DC/9"));
});

it("refuses the same GRN twice, and the same challan twice on one order", async () => {
  const ws = await newWorkspace();
  await record(ws, delivery("GRN-3101", "SBP/DC/9"));
  const before = await listReceipts(query, ws);

  expect(await record(ws, delivery("GRN-3101", "Another"))).toEqual({ added: false, alreadyRecorded: "grn" });
  expect(await record(ws, delivery("GRN-3102", "sbp dc 9"))).toEqual({ added: false, alreadyRecorded: "challan" });
  expect(await listReceipts(query, ws)).toEqual(before);

  // The same number on another order is a different delivery, and so are two with no challan at all.
  expect(await record(ws, delivery("GRN-3103", "SBP/DC/9", "PO-2009"))).toEqual({ added: true });
  expect(await record(ws, delivery("GRN-3104", null))).toEqual({ added: true });
  expect(await record(ws, delivery("GRN-3105", "  "))).toEqual({ added: true });
});

it("records one of two identical deliveries sent at the same moment", async () => {
  for (let round = 0; round < 20; round++) {
    const ws = await newWorkspace();
    const press = () => tx(async (q) => addReceipt(q, ws, delivery(await nextGrn(q, ws), "SBP/DC/9")));
    const results = await Promise.all([press(), press()]);
    expect(results.filter((r) => r.added), `round ${round}`).toHaveLength(1);
    expect(results.find((r) => !r.added)).toEqual({ added: false, alreadyRecorded: "challan" });
  }
});

it("gives parallel deliveries different GRNs", async () => {
  const ws = await newWorkspace();
  const grns = await Promise.all(Array.from({ length: 10 }, () => nextGrn(query, ws)));
  expect(grns.sort()).toEqual(Array.from({ length: 10 }, (_, i) => `GRN-${3101 + i}`));
});

it("adds up every confirmation of a month, because a buyer may confirm extra work later", async () => {
  const ws = await newWorkspace();
  const january = { poNumber: "PO-2003", month: "2027-01", amount: 5_000_000, confirmedBy: "Meera" };
  await addServiceConfirmation(query, ws, january);
  await addServiceConfirmation(query, ws, { ...january, amount: 900_000 });
  const stored = (await listServiceConfirmations(query, ws)).filter((one) => one.month === "2027-01");
  expect(stored.map((one) => one.amount).sort()).toEqual([5_000_000, 900_000]);
});
