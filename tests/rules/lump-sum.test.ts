/** One lump sum for a whole order, when the amount is close to the order's value but not the same. */
import { describe, expect, test } from "vitest";
import type { Reading } from "@/lib/types";
import { field, invoiceFor, rupees, Workspace } from "./helpers";

/** PO-2011 is for ₹76,000: desks, chairs and drawers. All of it was received. */
const lumpSum = (ws: Workspace, price: number, changes: Partial<Reading> = {}) =>
  invoiceFor(ws.order("PO-2011"), { number: "NOS-362", lines: [{ description: "Office furniture set as per order", unit: "Set", qty: 1, price }] }, changes);
const NO_PO = { poNumber: field<string>(null) };
const WHOLE_ORDER = [{ lineNo: 1, qty: 4 }, { lineNo: 2, qty: 4 }, { lineNo: 3, qty: 4 }];

test.each([
  ["exact", 76000, "pass", "Prices match PO-2011."],
  ["₹1 more, which is rounding", 76001, "pass", "Prices match PO-2011."],
  ["1% under", 75240, "note", "The whole order is billed at ₹760 less than PO-2011."],
  ["2% under", 74480, "note", "The whole order is billed at ₹1,520 less than PO-2011."],
])("%s: approved without a question", (_name, price, status, sentence) => {
  const ws = new Workspace();
  const decision = ws.receive(lumpSum(ws, price));
  expect(decision).toMatchObject({ outcome: "approved", ledger: { taxable: rupees(price), acceptedPriceRise: 0, billed: WHOLE_ORDER } });
  expect(decision.checks.find((check) => check.rule === "R8s")).toMatchObject({ status, sentence });
});

test.each([
  ["1% over", 76760, 760, "The whole order is billed at ₹760 more than PO-2011, 1% more."],
  ["2% over", 77520, 1520, "The whole order is billed at ₹1,520 more than PO-2011, 2% more."],
  ["an uneven amount", 76333, 333, "The whole order is billed at ₹333 more than PO-2011, 0.4% more."],
])("%s: the buyer is asked about the difference, never about the whole amount", (_name, price, more, sentence) => {
  const ws = new Workspace();
  const decision = ws.receive(lumpSum(ws, price));
  expect(decision).toMatchObject({ outcome: "needs_review", failed: ["R8s"], sentence, question: { role: "buyer" }, ledger: { acceptedPriceRise: rupees(more), billed: WHOLE_ORDER } });
  expect(decision.question!.choices[0].label).toBe(`Accept ₹${more.toLocaleString("en-IN")} more`);
  expect(ws.act(decision.invoice, "meera", { type: "accept_price" }).outcome).toBe("approved");
  // The goods are used up now, so an itemised bill for the same furniture is held.
  const again = ws.receive(invoiceFor(ws.order("PO-2011"), { number: "NOS-370", lines: [{ description: "Work desk 1200 mm", qty: 4, price: 11500 }] }));
  expect(again).toMatchObject({ outcome: "held", failed: ["R10", "R9"] });
});

test("more than 2% away isn't taken for the whole order", () => {
  for (const price of [77900, 74100]) {
    const ws = new Workspace();
    expect(ws.receive(lumpSum(ws, price)).lineMatches[0].how, String(price)).toBe("none");
    const other = new Workspace();
    expect(other.receive(lumpSum(other, price, NO_PO)).sentence).toBe("No order number (PO) is printed, and no open order with Nimbus Office Systems Pvt Ltd fits.");
  }
});

test("a difference spread over many units is still right to the rupee", () => {
  const ws = new Workspace();
  ws.deliver("PO-2015", 10000);
  const set = { description: "Launch packaging as per order", unit: "Lot", qty: 1, price: 963333 };
  const decision = ws.receive(invoiceFor(ws.order("PO-2015"), { number: "SBP-810", lines: [set] }));
  expect(decision).toMatchObject({ outcome: "needs_review", failed: ["R8s"], ledger: { acceptedPriceRise: rupees(3333) } });
});

describe("the price limits stay as they are", () => {
  test("above ₹5,000 on one order, two people must agree", () => {
    const ws = new Workspace();
    ws.deliver("PO-2015", 10000);
    const set = { description: "Launch packaging as per order", unit: "Lot", qty: 1, price: 969600 };
    const decision = ws.receive(invoiceFor(ws.order("PO-2015"), { number: "SBP-810", lines: [set] }));
    expect(decision).toMatchObject({ outcome: "held", failed: ["R8"], sentence: "The whole order is billed at ₹9,600 more than PO-2015, 1% more." });
  });

  test("a stricter policy counts", () => {
    const ws = new Workspace();
    ws.settings.smallPriceRisePct = 0.5;
    const decision = ws.receive(lumpSum(ws, 76760));
    expect(decision).toMatchObject({ outcome: "held", failed: ["R8"], ledger: { acceptedPriceRise: rupees(760) } });
    ws.act(decision.invoice, "meera", { type: "accept_price", reason: "steel went up" });
    expect(ws.act(decision.invoice, "farhan", { type: "accept_price" }).outcome).toBe("approved");
  });
});

test.each([76000, 76760, 75240, 77520])("without a PO number, ₹%i still leads to the order", (price) => {
  const ws = new Workspace();
  const asked = ws.receive(lumpSum(ws, price, NO_PO));
  expect(asked).toMatchObject({ outcome: "needs_review", failed: ["R7s"] });
  expect(asked.question!.choices[0].action).toEqual({ type: "confirm_po", poNumber: "PO-2011" });
  const confirmed = ws.act(asked.invoice, "asha", { type: "confirm_po", poNumber: "PO-2011" });
  expect(confirmed.failed).toEqual(price > 76000 ? ["R8s"] : []);
});

test("partly received: the missing goods are asked about at once with the price", () => {
  const ws = new Workspace();
  ws.receipts.find((receipt) => receipt.poNumber === "PO-2011")!.lines[1].acceptedQty = 3;
  const decision = ws.receive(lumpSum(ws, 76760));
  expect(decision).toMatchObject({ outcome: "needs_review", failed: ["R8s", "R9"], ledger: { acceptedPriceRise: rupees(760) } });
  const accepted = ws.act(decision.invoice, "meera", { type: "accept_price" });
  expect(accepted).toMatchObject({ outcome: "held", failed: ["R9"], sentence: "4 billed, 3 received. 1 chair hasn't arrived." });
  // The credit is for one chair at the billed price: ₹4,200 and 1%.
  const credited = ws.act(decision.invoice, "asha", { type: "credit_note", number: "CN-9", lineNo: 2, qty: 1 });
  expect(credited).toMatchObject({ outcome: "approved", ledger: { taxable: rupees(76760 - 4242), acceptedPriceRise: rupees(760 - 42) } });
});
