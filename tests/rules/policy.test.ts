/** The five settings a company may change. */
import { expect, test } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/demo/data";
import type { PolicySettings } from "@/lib/types";
import { field, invoiceFor, rupees, Workspace } from "./helpers";

function workspace(settings: Partial<PolicySettings>): Workspace {
  const ws = new Workspace();
  ws.settings = { ...DEFAULT_SETTINGS, ...settings };
  return ws;
}
const bolts = (ws: Workspace, date = "2026-12-28") => invoiceFor(ws.order("PO-2001"), { number: "DF/2612", qty: 120, date });
const washersWithoutPo = (ws: Workspace) => invoiceFor(ws.order("PO-2007"), { number: "DF/2630", qty: 150 }, { poNumber: field<string>(null) });

test("missing PO number: 'reject' turns the invoice away without asking", () => {
  const ws = workspace({ missingPo: "reject" });
  const decision = ws.receive(washersWithoutPo(ws));
  expect(decision).toMatchObject({ outcome: "rejected", headline: "R7s", question: null });
  expect(decision.sentence).toContain("No order number (PO) is printed");
});

test("testing a 'no PO, no pay' policy on a past invoice ignores an earlier confirmation", () => {
  const ws = workspace({});
  const { invoice } = ws.receive(washersWithoutPo(ws));
  expect(ws.act(invoice, "asha", { type: "confirm_po", poNumber: "PO-2007" }).outcome).toBe("approved");
  ws.settings.missingPo = "reject";
  expect(ws.check(invoice).outcome).toBe("rejected");
});

test("missing PO number: several orders fit, so the Accountant picks one", () => {
  const ws = workspace({});
  const decision = ws.receive(invoiceFor(ws.order("PO-2008"), { number: "NOS-361", qty: 12 }, { poNumber: field<string>(null) }));
  expect(decision).toMatchObject({ outcome: "needs_review", failed: ["R7s"], question: { role: "ap_reviewer" } });
  expect(decision.sentence).toBe("No order number (PO) is printed, and 2 open orders could fit: PO-2008 and PO-2011.");
  expect(decision.question!.choices.map((choice) => choice.label)).toEqual([
    "PO-2008, Desks for the 5th floor", "PO-2011, Furniture for the meeting room", "Reject, ask the supplier for the PO number",
  ]);
  // The answer is checked like any other order: 12 desks fit PO-2008, but PO-2011 is for only 4.
  expect(ws.act(decision.invoice, "asha", { type: "confirm_po", poNumber: "PO-2011" })).toMatchObject({ outcome: "held", poNumber: "PO-2011" });
  expect(ws.act(decision.invoice, "asha", { type: "confirm_po", poNumber: "PO-2008" })).toMatchObject({ outcome: "approved", poNumber: "PO-2008" });
});

test("missing PO number: no order fits, so only the supplier can say", () => {
  const ws = workspace({});
  const decision = ws.receive({ ...invoiceFor(ws.order("PO-2008"), { number: "NOS-362", qty: 1 }), poNumber: field<string>(null), lines: [] });
  expect(decision.failed).toContain("R7");
  expect(decision.checks.find((check) => check.rule === "R7")!.sentence).toBe("No order number (PO) is printed, and no open order with Nimbus Office Systems Pvt Ltd fits.");
});

test("an order that is closed, unknown or another supplier's", () => {
  const ws = workspace({});
  const closed = ws.receive(invoiceFor(ws.order("PO-1990"), { number: "NOS-400", qty: 1 }));
  expect([closed.headline, closed.sentence]).toEqual(["R7", "PO-1990 is closed."]);
  for (const poNumber of ["PO-9999", "PO-2005"]) {
    const decision = ws.receive({ ...bolts(ws), poNumber: field(poNumber) }, {});
    expect(decision.checks.find((check) => check.rule === "R7")!.sentence).toBe(`${poNumber} isn't an order we placed with Deccan Fasteners Pvt Ltd.`);
  }
});

test("finance sign-off above an amount", () => {
  const ws = workspace({ financeSignoffAbove: rupees(100000) });
  const decision = ws.receive(bolts(ws));
  expect(decision).toMatchObject({ outcome: "needs_review", failed: ["R12"], question: { role: "finance_lead" } });
  expect(ws.act(decision.invoice, "asha", { type: "finance_signoff" }).outcome).toBe("needs_review");
  expect(ws.act(decision.invoice, "farhan", { type: "finance_signoff" }).outcome).toBe("approved");
  expect(workspaceOutcome({ financeSignoffAbove: rupees(120360) })).toBe("approved");
});

test("an invoice older than the limit", () => {
  const ws = workspace({ maxInvoiceAgeDays: 30 });
  const decision = ws.receive(bolts(ws, "2026-11-20"));
  expect(decision).toMatchObject({ outcome: "needs_review", failed: ["R13"], sentence: "The invoice is 40 days old. The limit is 30." });
  expect(ws.act(decision.invoice, "asha", { type: "accept_age", reason: "it was lost in the post" }).outcome).toBe("approved");
  expect(workspaceOutcome({ maxInvoiceAgeDays: 2 })).toBe("approved");
});

function workspaceOutcome(settings: Partial<PolicySettings>) {
  const ws = workspace(settings);
  return ws.receive(bolts(ws)).outcome;
}
