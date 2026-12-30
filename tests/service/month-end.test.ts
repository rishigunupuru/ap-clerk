/** The month-end draft: balanced, built from receipts and confirmations, and smaller once an invoice is approved. */
import { expect, it, vi } from "vitest";
import { query } from "@/lib/db/client";
import { addServiceConfirmation } from "@/lib/db/receipts";
import { PURCHASE_ORDERS } from "@/lib/demo/data";
import { debitAccountFor } from "@/lib/demo/accounts";
import type { MonthEndView } from "@/lib/views";
import { setUpServiceDatabase, setUpTestReader } from "../support/setup";
import { fileFor } from "../support/replay";
import { delivery, Visitor } from "../support/visitor";

setUpServiceDatabase("month_end");
setUpTestReader();

const monthEnd = (visitor: Visitor) => visitor.get<MonthEndView>("/api/month-end");
const sum = (rows: { amount: number }[]) => rows.reduce((total, row) => total + row.amount, 0);

it("is a balanced draft with an account, a calculation and evidence on every line", async () => {
  const view = await monthEnd(new Visitor("examples"));
  expect(view).toMatchObject({
    status: "draft", asOf: "2026-12-30", period: "2026-12", postingDate: "2026-12-31", reversesOn: "2027-01-01",
  });
  expect(sum(view.rows)).toBe(view.total);
  expect(sum(view.debits)).toBe(view.total);
  expect(view.credits, "services are not goods, so they have their own account").toEqual([
    { account: "Goods received, not invoiced", amount: 112_300_000 }, { account: "Accrued expenses", amount: 39_500_000 },
  ]);
  expect(sum(view.credits)).toBe(view.total);
  for (const { account, amount } of view.credits) expect(sum(view.rows.filter((row) => row.creditAccount === account))).toBe(amount);
  for (const row of view.rows) expect([row.debitAccount, row.calculation, row.evidence].every((text) => text !== ""), row.what).toBe(true);
  expect(view.rows.find((row) => row.poNumber === "PO-2005")).toMatchObject({
    debitAccount: "Inventory, packing material", calculation: "2,000 boxes x ₹48", evidence: "GRN-3005, 21 Dec 2026", amount: 9_600_000, runId: "start-bank",
  });
  expect(view.rows.find((row) => row.poNumber === "PO-2010")).toMatchObject({
    debitAccount: "Housekeeping and cleaning expense", calculation: "₹45,000 confirmed", evidence: "Confirmed by Meera", amount: 4_500_000, runId: null,
  });
});

it("follows what arrives and what is approved", async () => {
  const visitor = new Visitor("examples");
  const before = await monthEnd(visitor);
  // 7,500 of the 10,000 cartons are on the two invoices that get approved at once. The third waits for its bank account.
  await visitor.deliver(delivery("PO-2015", 10_000));
  const after = await monthEnd(visitor);
  expect(after.rows.find((row) => row.poNumber === "PO-2015")).toMatchObject({ quantity: "2,500 cartons", amount: 24_000_000, runId: "start-delivery-3" });
  expect(after.total).toBe(before.total + 24_000_000);
});

it("a rejected invoice did arrive: the line says so, links to it, and isn't counted as an open question", async () => {
  const visitor = new Visitor("examples");
  await visitor.act("start-short", { type: "reject", why: "wrong_invoice" });
  await visitor.act("start-messy", { type: "reject", why: "no_po" });
  const { rows } = await monthEnd(visitor);
  const row = (po: string) => rows.find((one) => one.poNumber === po);
  expect(row("PO-2004")).toMatchObject({ why: "NOS-355 was rejected. Waiting for a corrected invoice.", runId: "start-short", hasOpenInvoice: false, amount: 33_600_000 });
  expect(row("PO-2011"), "the only order it fitted").toMatchObject({ why: "NOS-360 was rejected. Waiting for a corrected invoice.", runId: "start-messy", hasOpenInvoice: false });
  expect(row("PO-2009")).toMatchObject({ why: "No invoice has arrived yet.", runId: null, hasOpenInvoice: false });
  expect(row("PO-2005")).toMatchObject({ runId: "start-bank", hasOpenInvoice: true });
});

it("a corrected invoice takes the place of the rejected one, and a rejected copy is never waited for", async () => {
  const visitor = new Visitor("examples");
  await visitor.act("start-short", { type: "reject", why: "wrong_invoice" });
  const corrected = await visitor.upload(await fileFor("short"));
  const why = async (po: string) => (await monthEnd(visitor)).rows.find((one) => one.poNumber === po)!;
  expect(await why("PO-2004")).toMatchObject({ why: expect.stringMatching(/^NOS-355: held/), runId: corrected.id, hasOpenInvoice: true });

  const [copy] = await visitor.example("bank", true);
  expect(copy.decision!.headline).toBe("R6");
  await visitor.act(copy.id, { type: "reject", why: "duplicate" });
  expect(await why("PO-2005")).toMatchObject({ runId: "start-bank", hasOpenInvoice: true });
});

const setClock = (day: string) => vi.setSystemTime(new Date(`${day}T12:00:00+05:30`));

it.each([
  ["2026-12-31", "2026-12", "2026-12-31", "2027-01-01"],
  ["2027-01-02", "2026-12", "2026-12-31", "2027-01-01"],
  ["2027-01-10", "2026-12", "2026-12-31", "2027-01-01"],
  ["2027-01-11", "2027-01", "2027-01-31", "2027-02-01"],
  ["2028-03-05", "2028-02", "2028-02-29", "2028-03-01"],
])("on %s it closes %s: for the first 10 days, that is the month just ended", async (today, period, postingDate, reversesOn) => {
  setClock(today);
  expect(await monthEnd(new Visitor())).toMatchObject({ asOf: today, period, postingDate, reversesOn });
});

it("what arrives in January is left out of December's draft", async () => {
  const visitor = new Visitor("examples");
  setClock("2026-12-31");
  await visitor.get("/api/dashboard"); // The starting queue is filled on the first visit.
  const december = await monthEnd(visitor);

  setClock("2027-01-02");
  await visitor.deliver(delivery("PO-2004", 5, { receivedOn: "2027-01-02" }));
  await addServiceConfirmation(query, visitor.id, { poNumber: "PO-2010", month: "2027-01", amount: 4_500_000, confirmedBy: "Meera" });
  const stillDecember = await monthEnd(visitor);
  expect([stillDecember.total, stillDecember.rows.length]).toEqual([december.total, december.rows.length]);
  expect(stillDecember.rows.find((row) => row.poNumber === "PO-2004")).toMatchObject({ quantity: "80 chairs", evidence: "GRN-3004, 22 Dec 2026" });

  setClock("2027-01-11");
  const january = await monthEnd(visitor);
  expect(january.rows.find((row) => row.poNumber === "PO-2004")).toMatchObject({ quantity: "85 chairs" });
  expect(january.total, "five more chairs and another month of housekeeping").toBe(december.total + 2_100_000 + 4_500_000);
});

it("knows an account for everything the company orders", () => {
  const codes = PURCHASE_ORDERS.flatMap((order) => order.lines.map((line) => line.itemCode));
  expect(codes.filter((code) => debitAccountFor(code) === "Account to be chosen by finance")).toEqual([]);
});
