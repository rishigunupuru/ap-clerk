/** What people can and can't do: corrections, two-person approvals, and who is asked next. */
import { describe, expect, test } from "vitest";
import { twoPeople } from "@/lib/rules/decisions";
import type { Decision, HumanDecision, Role } from "@/lib/types";
import { field, GOOD_QUALITY, invoiceFor, OTHER_ACCOUNT, rupees, SCAN_QUALITY, Workspace } from "./helpers";

const labels = (decision: Decision) => decision.question?.choices.map((choice) => choice.label);
const ruleOf = (decision: Decision, rule: string) => decision.checks.find((check) => check.rule === rule)!;

describe("bank details need two different people", () => {
  function changedBank() {
    const ws = new Workspace();
    const decision = ws.receive(invoiceFor(ws.order("PO-2005"), { number: "SBP-774", qty: 2000 }, { bankAccount: field(OTHER_ACCOUNT) }));
    return { ws, invoice: decision.invoice, decision };
  }

  test("the first question says which number to call: ours, not the one on the invoice", () => {
    const { decision } = changedBank();
    expect(decision.question).toMatchObject({ role: "ap_reviewer", personId: "asha" });
    expect(decision.question!.text).toContain("040-5550-0222, the number we have in our records");
    expect(labels(decision)).toEqual(["Misprint: pay the account in our records, ending 0022", "They changed banks: update our record", "They didn't send this: reject as suspected fraud"]);
  });

  test("a misprint: the second person is told who agreed first, and payment goes to the account in our records", () => {
    const { ws, invoice } = changedBank();
    const waiting = ws.act(invoice, "asha", { type: "bank_misprint", reason: "called them" });
    expect(waiting).toMatchObject({ outcome: "held", question: { rule: "R11", role: "finance_lead", personId: "farhan" } });
    expect(waiting.question!.text).toBe('Asha says it\'s a misprint ("called them"). Do you agree?');
    const approved = ws.act(invoice, "farhan", { type: "bank_misprint" });
    expect(approved.outcome).toBe("approved");
    expect(approved.sentence).toContain("to the account in our records ending 0022");
    expect(ruleOf(approved, "R11").sentence).toContain("Payment goes to the account in our records, ending 0022.");
  });

  test("a genuine change is approved only after our record is updated", () => {
    const { ws, invoice } = changedBank();
    expect(ws.act(invoice, "asha", { type: "bank_genuine" }).outcome).toBe("held");
    const approved = ws.act(invoice, "farhan", { type: "bank_genuine" });
    expect(approved.outcome).toBe("approved");
    expect(ruleOf(approved, "R11").sentence).toBe("The bank account matches our record (ending 0099).");
  });

  test("after a genuine change, an invoice with the account we had before is not called a misprint", () => {
    const { ws, invoice } = changedBank();
    ws.act(invoice, "asha", { type: "bank_genuine" });
    ws.act(invoice, "farhan", { type: "bank_genuine" });
    ws.deliver("PO-2015", 4000);
    const old = ws.receive(invoiceFor(ws.order("PO-2015"), { number: "SBP-801", qty: 4000 }, { bankAccount: field("50200022200022") }));
    expect(old).toMatchObject({ outcome: "held", failed: ["R11"], sentence: "The invoice shows Sri Balaji Packaging's previous account, ending 0022. Our record now has the account ending 0099." });
    expect(labels(old)).toEqual(["Previous account: pay the one in our records, ending 0099", "They still use it: change our record back", "They didn't send this: reject as suspected fraud"]);
    const waiting = ws.act(old.invoice, "asha", { type: "bank_misprint", reason: "called them" });
    expect(waiting.question!.text).toBe('Asha says to pay the account in our records, not the previous one ("called them"). Do you agree?');
    const approved = ws.act(old.invoice, "farhan", { type: "bank_misprint" });
    expect(approved.outcome).toBe("approved");
    expect(approved.checks.map((check) => check.sentence).join(" ")).not.toMatch(/misprint/i);
  });

  test.each([["asha", "asha"], ["farhan", "asha"], ["meera", "farhan"], ["farhan", "farhan"]])("%s then %s isn't enough", (one, two) => {
    const { ws, invoice } = changedBank();
    ws.act(invoice, one, { type: "bank_misprint" });
    expect(ws.act(invoice, two, { type: "bank_misprint" }).outcome).toBe("held");
  });

  test("the two people must agree on the same thing", () => {
    const { ws, invoice } = changedBank();
    ws.act(invoice, "asha", { type: "bank_misprint" });
    expect(ws.act(invoice, "farhan", { type: "bank_genuine" }).outcome).toBe("held");
  });

  test("one person can't swap a clearly printed account by calling it a correction", () => {
    const { ws, invoice } = changedBank();
    expect(ws.act(invoice, "asha", { type: "correct_field", field: "bankAccount", value: "50200022200022" }).headline).toBe("R11");
  });
});

test("one person holding both roles still counts as one person", () => {
  const decision = (role: Role): HumanDecision => ({ id: role, action: { type: "bank_misprint" }, personId: "asha", personName: "Asha", role, at: "2026-12-30" });
  expect(twoPeople([decision("ap_reviewer"), decision("finance_lead")], ["bank_misprint"]).second).toBeNull();
});

describe("raising an order needs procurement, then the finance lead", () => {
  function overTheOrder() {
    const ws = new Workspace();
    const decision = ws.receive(invoiceFor(ws.order("PO-2003"), { number: "CFS/083", price: 350000 }));
    return { ws, invoice: decision.invoice, decision };
  }

  test("two matching approvals raise it", () => {
    const { ws, invoice, decision } = overTheOrder();
    expect(decision.question).toMatchObject({ role: "procurement", personId: "divya", choices: [{ label: "Raise PO-2003 by ₹50,000", action: { type: "raise_po", amount: rupees(50000) } }, {}] });
    const waiting = ws.act(invoice, "divya", { type: "raise_po", amount: rupees(50000), reason: "extra floor" });
    expect(waiting.question).toMatchObject({ role: "finance_lead", text: 'Divya wants to raise PO-2003 by ₹50,000 ("extra floor"). Do you agree?' });
    expect(ws.act(invoice, "farhan", { type: "raise_po", amount: rupees(50000) }).outcome).toBe("approved");
  });

  test("different amounts don't count", () => {
    const { ws, invoice } = overTheOrder();
    ws.act(invoice, "divya", { type: "raise_po", amount: rupees(50000) });
    const decision = ws.act(invoice, "farhan", { type: "raise_po", amount: rupees(500000) });
    expect(decision).toMatchObject({ outcome: "held", question: { role: "finance_lead" } });
  });

  test("if the agreed raise is too small, procurement is asked again for the rest", () => {
    const { ws, invoice } = overTheOrder();
    ws.act(invoice, "divya", { type: "raise_po", amount: rupees(20000) });
    const decision = ws.act(invoice, "farhan", { type: "raise_po", amount: rupees(20000) });
    expect(decision).toMatchObject({ outcome: "held", question: { role: "procurement", choices: [{ action: { amount: rupees(30000) } }, {}] } });
  });
});

describe("price rises", () => {
  const anchors = (ws: Workspace, price: number) => ws.receive(invoiceFor(ws.order("PO-2012"), { number: "DF/2660", qty: 80, price })).invoice;

  test("after the buyer accepts, the finance lead is asked and told who accepted", () => {
    const ws = new Workspace();
    const decision = ws.act(anchors(ws, 1325), "meera", { type: "accept_price", reason: "steel went up" });
    expect(decision.question).toMatchObject({ role: "finance_lead", text: 'Meera accepted ₹6,000 above the order price ("steel went up"). Do you agree?' });
  });

  test("the finance lead can't go first", () => {
    const ws = new Workspace();
    const invoice = anchors(ws, 1325);
    ws.act(invoice, "farhan", { type: "accept_price" });
    expect(ws.act(invoice, "meera", { type: "accept_price" })).toMatchObject({ outcome: "held", question: { role: "finance_lead" } });
  });

  test("an accepted rise doesn't use up the order, so the rest still fits", () => {
    const ws = new Workspace();
    const { invoice } = ws.receive(invoiceFor(ws.order("PO-2012"), { number: "DF/2662", qty: 40, price: 1262.5 }));
    expect(ws.act(invoice, "meera", { type: "accept_price" }).outcome).toBe("approved");
    expect(ws.receive(invoiceFor(ws.order("PO-2012"), { number: "DF/2663", qty: 40, price: 1250 })).outcome).toBe("approved");
  });

  test("acceptance doesn't carry over to another order chosen later", () => {
    const ws = new Workspace();
    const invoice = anchors(ws, 1262.5);
    expect(ws.act(invoice, "meera", { type: "accept_price" }).outcome).toBe("approved");
    ws.addOrder("PO-3001", "DEC", 80, 1240);
    const cheaper = ws.order("PO-3001");
    cheaper.lines[0] = { ...ws.order("PO-2012").lines[0], unitPrice: rupees(1240) };
    ws.deliver("PO-3001", 80);
    expect(ws.act(invoice, "asha", { type: "confirm_po", poNumber: "PO-3001" }).headline).toBe("R8s");
  });

  test("a charge that isn't on the order needs two people, however small, and doesn't use up the order", () => {
    const ws = new Workspace();
    const decision = ws.receive(invoiceFor(ws.order("PO-2012"), { number: "DF/2661", lines: [{ qty: 80, price: 1250 }, { description: "Freight", unit: null, qty: null, price: null, amount: 500 }] }));
    expect(decision).toMatchObject({ outcome: "held", failed: ["R8"], sentence: '"Freight" isn\'t on PO-2012. That adds ₹500.' });
    ws.act(decision.invoice, "meera", { type: "accept_price" });
    const approved = ws.act(decision.invoice, "farhan", { type: "accept_price" });
    expect(approved).toMatchObject({ outcome: "approved", ledger: { acceptedPriceRise: rupees(500) } });
  });
});

describe("corrections settle a doubtful reading", () => {
  test("two readings of a scan differ: the person picks what is on the page", () => {
    const ws = new Workspace();
    const reading = invoiceFor(ws.order("PO-2001"), { number: "DF/2672", qty: 120 });
    const decision = ws.receive(reading, { quality: { ...SCAN_QUALITY, disagreements: [{ field: "invoiceNumber", first: "DF/2672", second: "DF/2612" }] } });
    expect(decision).toMatchObject({ outcome: "needs_review", headline: "R2", sentence: "Two readings of the invoice number differ: DF/2672 and DF/2612." });
    expect(labels(decision)).toEqual(["It says DF/2672", "It says DF/2612", "Type the invoice number", "Reject, ask for a corrected invoice"]);
    expect(ws.act(decision.invoice, "asha", decision.question!.choices[1].action).outcome).toBe("approved");
  });

  test("quoted words that aren't in the PDF: the person confirms the value", () => {
    const ws = new Workspace();
    const decision = ws.receive(invoiceFor(ws.order("PO-2001"), { number: "DF/2612", qty: 120 }), { quality: { ...GOOD_QUALITY, quotesNotFound: ["total"] } });
    expect(decision.sentence).toBe("The total was read as ₹1,20,360, but those words aren't in the PDF.");
    expect(ws.act(decision.invoice, "asha", decision.question!.choices[0].action).outcome).toBe("approved");
  });

  test("a scan that was read only once isn't trusted", () => {
    const ws = new Workspace();
    expect(ws.receive(invoiceFor(ws.order("PO-2001"), { number: "DF/2612", qty: 120 }), { quality: { ...SCAN_QUALITY, readings: 1 } }).headline).toBe("R2");
  });

  test("a clearly printed number or date can't be 'corrected' to get past the duplicate check", () => {
    const ws = new Workspace();
    const { invoice } = ws.receive(invoiceFor(ws.order("PO-2002"), { number: "INV 1987", qty: 10, date: "2026-12-10" }));
    expect(ws.act(invoice, "asha", { type: "correct_field", field: "invoiceNumber", value: "INV-1988" }).headline).toBe("R6");
    expect(ws.act(invoice, "asha", { type: "correct_field", field: "invoiceDate", value: "2026-03-10" }).headline).toBe("R6");
    expect(ws.act(invoice, "asha", { type: "not_duplicate" }).headline).toBe("R6");
  });

  test("'replace the earlier copy' never sets aside an approved invoice or a different one", () => {
    const ws = new Workspace();
    const { invoice } = ws.receive(invoiceFor(ws.order("PO-2001"), { number: "DF/2612", qty: 60 }));
    const again = ws.add(invoiceFor(ws.order("PO-2001"), { number: "DF-2612", qty: 60 }));
    ws.note(again, "asha", { type: "replace_earlier", runId: invoice.runId });
    expect(ws.check(again).outcome).toBe("blocked");

    const held = ws.receive(invoiceFor(ws.order("PO-2005"), { number: "SBP-774", qty: 2000 }, { bankAccount: field(OTHER_ACCOUNT) })).invoice;
    const other = ws.add(invoiceFor(ws.order("PO-2005"), { number: "SBP-775", qty: 1500 }));
    ws.note(other, "asha", { type: "replace_earlier", runId: held.runId });
    expect(ws.check(other).headline).toBe("R9q");
  });

  test("only the Accountant's correction counts, and an empty one does nothing", () => {
    const ws = new Workspace();
    const { invoice } = ws.receive(invoiceFor(ws.order("PO-2001"), { number: null, qty: 120 }));
    expect(ws.act(invoice, "ravi", { type: "correct_field", field: "invoiceNumber", value: "DF/2612" }).headline).toBe("R1");
    expect(ws.act(invoice, "asha", { type: "correct_field", field: "invoiceNumber", value: " " }).headline).toBe("R1");
  });

  test("a line with an unknown description counts as an extra charge, so two people must accept it", () => {
    const ws = new Workspace();
    const { headline } = ws.receive(invoiceFor(ws.order("PO-2001"), { number: "DF/2612", lines: [{ description: "Fixing kit", unit: "box", qty: 120, price: 850 }] }));
    expect(headline).toBe("R8");
  });
});

describe("credit notes", () => {
  const offered = (decision: Decision) => labels(decision)!.filter((label) => label.startsWith("Record a credit note"));

  test("goods that never arrived can be settled with a credit note, not only goods that were rejected", () => {
    const ws = new Workspace();
    const { invoice, ...decision } = ws.receive(invoiceFor(ws.order("PO-2004"), { number: "NOS-355", qty: 100 }));
    expect(offered(decision)).toEqual(["Record a credit note for 20 chairs (Asha)"]);
    expect(ws.act(invoice, "asha", { type: "credit_note", number: "CN-1", lineNo: 1, qty: 20 })).toMatchObject({ outcome: "approved", ledger: { total: rupees(396480) } });
  });

  test("it isn't offered when nothing would be left to pay, or when enough arrived but is spoken for", () => {
    const ws = new Workspace();
    expect(offered(ws.receive(invoiceFor(ws.order("PO-2015"), { number: "SBP-801", qty: 4000 }))), "nothing arrived").toEqual([]);
    expect(offered(ws.receive(invoiceFor(ws.order("PO-2002"), { number: "INV-2000", qty: 10 }))), "used by INV-1987").toEqual([]);
  });

  test("the same credit note counts once, and one without a number doesn't count", () => {
    const ws = new Workspace();
    const { invoice } = ws.receive(invoiceFor(ws.order("PO-2004"), { number: "NOS-355", qty: 100 }));
    const credit = { type: "credit_note", number: "CN-1", lineNo: 1, qty: 10 } as const;
    ws.act(invoice, "asha", { ...credit, number: "" });
    ws.act(invoice, "asha", credit);
    const decision = ws.act(invoice, "asha", { ...credit, number: "cn 1" });
    expect(decision).toMatchObject({ outcome: "held", ledger: { billed: [{ lineNo: 1, qty: 90 }] } });
    expect(ws.act(invoice, "asha", { ...credit, number: "CN-2" })).toMatchObject({ outcome: "approved", ledger: { billed: [{ lineNo: 1, qty: 80 }] } });
  });

  test("a credit note can't take off more than was billed", () => {
    const ws = new Workspace();
    const { invoice } = ws.receive(invoiceFor(ws.order("PO-2004"), { number: "NOS-355", qty: 100 }));
    expect(ws.act(invoice, "asha", { type: "credit_note", number: "CN-1", lineNo: 1, qty: 500 }).ledger).toMatchObject({ taxable: 0, total: 0, billed: [{ lineNo: 1, qty: 0 }] });
  });
});

test("a rejected invoice stays rejected, says why, and asks nothing more", () => {
  const ws = new Workspace();
  const { invoice } = ws.receive(invoiceFor(ws.order("PO-2004"), { number: "NOS-355", qty: 100 }));
  const decision = ws.act(invoice, "ravi", { type: "reject", why: "other", reason: "wrong site" });
  expect(decision).toMatchObject({ outcome: "rejected", headline: null, question: null, sentence: 'Rejected by Ravi ("wrong site").' });
});
