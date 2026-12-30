/** The month-end draft: balanced, built from receipts and confirmations, and smaller once an invoice is approved. */
import { expect, it, vi } from "vitest";
import { PURCHASE_ORDERS } from "@/lib/demo/data";
import { debitAccountFor } from "@/lib/demo/accounts";
import type { MonthEndView } from "@/lib/views";
import { setUpServiceDatabase, setUpTestReader } from "../support/setup";
import { delivery, Visitor } from "../support/visitor";

setUpServiceDatabase("month_end");
setUpTestReader();

const monthEnd = (visitor: Visitor) => visitor.get<MonthEndView>("/api/month-end");
const sum = (rows: { amount: number }[]) => rows.reduce((total, row) => total + row.amount, 0);

it("is a balanced draft with an account, a calculation and evidence on every line", async () => {
  const view = await monthEnd(new Visitor("examples"));
  expect(view).toMatchObject({
    status: "draft", asOf: "2026-12-30", period: "2026-12", postingDate: "2026-12-31", reversesOn: "2027-01-01", creditAccount: "Goods received, not invoiced",
  });
  expect(sum(view.rows)).toBe(view.total);
  expect(sum(view.debits), "the accounts add up to the credit").toBe(view.total);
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

it("posts on the last day of any month, also at the end of a year and in February", async () => {
  const visitor = new Visitor();
  const dates = async (now: string) => {
    vi.setSystemTime(new Date(`${now}T12:00:00+05:30`));
    const { postingDate, reversesOn } = await monthEnd(visitor);
    return [postingDate, reversesOn];
  };
  expect(await dates("2027-01-05")).toEqual(["2027-01-31", "2027-02-01"]);
  expect(await dates("2028-02-01")).toEqual(["2028-02-29", "2028-03-01"]);
});

it("knows an account for everything the company orders", () => {
  const codes = PURCHASE_ORDERS.flatMap((order) => order.lines.map((line) => line.itemCode));
  expect(codes.filter((code) => debitAccountFor(code) === "Account to be chosen by finance")).toEqual([]);
});
