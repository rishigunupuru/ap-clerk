/** Things that must hold for any invoice: no harmful change is approved, no crash, and always a fair question. */
import { describe, expect, test } from "vitest";
import { ROLES_FOR } from "@/lib/people";
import { evaluate } from "@/lib/rules";
import { HEADLINE_ORDER, RULES, ruleInfo } from "@/lib/rules/catalog";
import type { Action, Decision, Facts, Reading } from "@/lib/types";
import { field, GOOD_QUALITY, invoiceFor, OTHER_ACCOUNT, rupees, SCAN_QUALITY, seededRandom, TODAY, Workspace } from "./helpers";

type Random = ReturnType<typeof seededRandom>;
interface Start { ws: Workspace; poNumber: string; qty: number; price: number; reading: Reading }

/** A correct invoice for part of a random order, with a random date and number. */
function goodInvoice(random: Random): Start {
  const ws = new Workspace();
  const poNumber = random.pick(["PO-2001", "PO-2005", "PO-2006", "PO-2007", "PO-2008", "PO-2009", "PO-2012", "PO-2013"]);
  const item = ws.order(poNumber).lines[0];
  const qty = random.whole(Math.ceil(item.qty / 4), item.qty);
  const price = item.unitPrice / 100;
  const number = `${random.pick(["DF/", "NOS-", "SBP-", "INV/26-27/"])}${random.whole(3000, 9999)}`;
  return { ws, poNumber, qty, price, reading: invoiceFor(ws.order(poNumber), { number, qty, date: `2026-12-${random.whole(10, 28)}` }) };
}

const again = ({ ws, poNumber, qty, price, reading }: Start, change: { qty?: number; price?: number; gstRate?: number; unit?: string }) =>
  invoiceFor(ws.order(poNumber), {
    number: reading.invoiceNumber.value, date: reading.invoiceDate.value!, gstRate: change.gstRate,
    lines: [{ qty: change.qty ?? qty, price: change.price ?? price, unit: change.unit }],
  });

/** Each returns the invoice with exactly one thing wrong. */
const HARMFUL: Record<string, (start: Start, random: Random) => Reading> = {
  "price up": (start, random) => again(start, { price: Math.round(start.price * (1 + random.whole(5, 1000) / 1000) * 100) / 100 }),
  "quantity over": (start, random) => again(start, { qty: start.ws.order(start.poNumber).lines[0].qty + random.whole(1, 50) }),
  "wrong GST rate": (start, random) => again(start, { gstRate: random.pick([0, 5, 12, 18, 28].filter((rate) => rate !== start.ws.order(start.poNumber).lines[0].gstRate)) }),
  "wrong unit": (start, random) => again(start, { unit: random.pick(["Packets", "Kgs", "Sets", "Dozen", "Carton", "Lot"]) }),
  "changed bank": ({ reading }, random) => ({ ...reading, bankAccount: field(String(random.whole(10000000000, 99999999999))) }),
  "changed IFSC": ({ reading }, random) => ({ ...reading, ifsc: field(`DEMO0000${random.whole(600, 999)}`) }),
  "big round-off": ({ reading }, random) => {
    const roundOff = rupees(random.whole(2, 9999)) * random.pick([1, -1]);
    return { ...reading, roundOff: field(roundOff), total: field(reading.total.value! + roundOff) };
  },
  "altered total": ({ reading }, random) => ({ ...reading, total: field(reading.total.value! + rupees(random.whole(2, 50000))) }),
  "unconfirmed month": (start, random) => {
    const date = random.pick(["2026-05-31", "2026-07-31", "2026-08-31", "2026-10-31"]);
    return invoiceFor(start.ws.order(random.pick(["PO-2003", "PO-2010", "PO-2014"])), { number: `CFS/${random.whole(500, 900)}`, price: random.whole(10, 100) * 1000, date });
  },
  "repeated number written differently": (start, random) => {
    start.ws.receive(start.reading);
    const number = start.reading.invoiceNumber.value!;
    const rewritten = random.pick([number.toLowerCase(), number.replace(/[/-]/g, " "), number.replace(/[/-]/g, ""), ` ${number.replace(/[/-]/g, " - ")}`]);
    return { ...invoiceFor(start.ws.order(start.poNumber), { number: rewritten, qty: 1, date: "2026-12-29" }) };
  },
};

describe("one harmful change at a time, 60 random invoices each", () => {
  test.each(Object.keys(HARMFUL))("%s is never approved", (kind) => {
    const random = seededRandom(kind.length * 101);
    for (let i = 0; i < 60; i++) {
      const start = goodInvoice(random);
      const control = new Workspace();
      expect(control.receive(start.reading).outcome, "the invoice was fine before the change").toBe("approved");
      const changed = HARMFUL[kind](start, random);
      expect(start.ws.receive(changed).outcome, JSON.stringify(changed)).not.toBe("approved");
    }
  });
});

test("harmless differences in writing are still approved, 200 random invoices", () => {
  const random = seededRandom(5);
  const units: Record<string, string[]> = { box: ["Box", "BOXES", "Bx."], piece: ["Nos", "Nos.", "PCS", "Pieces", "Each"] };
  for (let i = 0; i < 200; i++) {
    const { ws, poNumber, reading } = goodInvoice(random);
    const item = ws.order(poNumber).lines[0];
    const vendor = ws.vendors.find((v) => v.code === ws.order(poNumber).vendorCode)!;
    const changed: Reading = {
      ...reading,
      invoiceNumber: field(random.pick([reading.invoiceNumber.value!.toLowerCase(), ` ${reading.invoiceNumber.value} `])),
      poNumber: field(random.pick([poNumber, poNumber.replace("-", " "), poNumber.replace("PO-", ""), poNumber.toLowerCase()])),
      supplierName: field(random.pick([...vendor.aliases, vendor.name.toUpperCase(), vendor.name.replace("Pvt Ltd", "Private Limited")])),
      supplierGstin: field(random.pick([vendor.gstin, vendor.gstin.toLowerCase(), vendor.gstin.replace(/(..)/, "$1 ")])),
      buyerName: field(random.pick(["Aurora Labs Private Limited", "AURORA LABS PVT. LTD.", "Aurora Labs"])),
      bankAccount: field(random.pick([vendor.bankAccount, vendor.bankAccount.replace(/(\d{4})(?=\d)/g, "$1 "), null])),
      lines: [{ ...reading.lines[0], unit: random.pick([...units[item.unit], null]), itemCode: random.pick([item.itemCode, item.itemCode.replace("-", " "), null]) }],
    };
    const decision = ws.receive(changed, { quality: random.pick([GOOD_QUALITY, SCAN_QUALITY]) });
    expect(decision.outcome, `${decision.sentence} ${JSON.stringify(changed)}`).toBe("approved");
  }
});

test("the AP reviewer can't push a harmful invoice through alone, whatever they press", () => {
  const random = seededRandom(11);
  for (const kind of ["price up", "wrong GST rate", "wrong unit", "changed bank", "changed IFSC", "big round-off", "unconfirmed month", "repeated number written differently"]) {
    const start = goodInvoice(random);
    const vendor = start.ws.vendors.find((v) => v.code === start.ws.order(start.poNumber).vendorCode)!;
    const good = start.reading;
    // The GST rate isn't printed on the line, so only the amounts show it.
    const harmful = HARMFUL[kind](start, random);
    const { invoice } = start.ws.receive({ ...harmful, lines: harmful.lines.map((line) => ({ ...line, gstRate: null })) });
    const everything: Action[] = [
      { type: "correct_field", field: "bankAccount", value: vendor.bankAccount }, { type: "correct_field", field: "invoiceNumber", value: "NEW-1" },
      { type: "correct_field", field: "invoiceDate", value: "2026-03-01" }, { type: "correct_field", field: "taxable", value: String(good.taxable.value! / 100) },
      ...(["cgst", "sgst", "igst", "total"] as const).map((name): Action => ({ type: "correct_field", field: name, value: String((good[name].value ?? 0) / 100) })),
      { type: "match_line", invoiceLineNo: 1, poLineNo: 1 }, { type: "not_duplicate" }, { type: "accept_age" }, { type: "accept_price" }, { type: "finance_signoff" },
      { type: "bank_misprint" }, { type: "bank_misprint" }, { type: "bank_genuine" }, { type: "bank_genuine" }, { type: "assign_delivery", grn: "GRN-3001" },
    ];
    for (const action of everything) expect(start.ws.act(invoice, "asha", action).outcome, `${kind}: ${action.type}`).not.toBe("approved");
  }
});

// ---------------------------------------------------------------- missing values

const FIELDS = Object.keys(invoiceFor(new Workspace().order("PO-2001"), { number: "X" })) as (keyof Reading)[];

test("any field may be blank: it never crashes and always lists every rule", () => {
  for (const poNumber of ["PO-2001", "PO-2003", "PO-2011"]) {
    for (const name of FIELDS) {
      const ws = new Workspace();
      const reading = invoiceFor(ws.order(poNumber), { number: "DF/2612", qty: 1 });
      const blank = name === "lines" || name === "challanNumbers" ? [] : name === "docType" ? null : name === "pricesIncludeTax" ? false : field(null);
      expect(ws.receive({ ...reading, [name]: blank } as Reading).checks).toHaveLength(17);
    }
  }
});

test("a reading with nothing in it needs a person", () => {
  const ws = new Workspace();
  const reading = invoiceFor(ws.order("PO-2001"), { number: null });
  const line = { lineNo: 1, description: null, itemCode: null, hsn: null, unit: null, qty: null, unitPrice: null, amount: null, gstRate: null, source: null, page: null };
  const empty = Object.fromEntries(FIELDS.map((name) => [name, name === "lines" ? [line] : name === "challanNumbers" ? [field(null)] : field(null)]));
  const decision = ws.receive({ ...reading, ...empty, docType: "tax_invoice", pricesIncludeTax: false } as unknown as Reading);
  expect(decision).toMatchObject({ outcome: "needs_review", headline: "R1", failed: ["R1", "R2", "R3"], vendorCode: null, poNumber: null });
});

test("missing amounts on a line are never approved", () => {
  for (const [name, word] of [["qty", "quantity"], ["unitPrice", "price"], ["amount", "amount"]]) {
    const ws = new Workspace();
    const reading = invoiceFor(ws.order("PO-2001"), { number: "DF/2612", qty: 120 });
    const decision = ws.receive({ ...reading, lines: [{ ...reading.lines[0], [name]: null }] });
    expect(decision).toMatchObject({ outcome: "needs_review", sentence: `Line 1 has no ${word}.` });
  }
  const ws = new Workspace();
  const lumpSum = invoiceFor(ws.order("PO-2001"), { number: "DF/2612", lines: [{ qty: null, price: null, amount: 50000 }] });
  expect(ws.receive(lumpSum)).toMatchObject({ outcome: "held", failed: ["R9"], sentence: "The invoice gives no quantity for Hex bolt M12 x 50 mm, zinc plated." });
});

test("an unknown supplier and a supplier who isn't approved", () => {
  const ws = new Workspace();
  const reading = invoiceFor(ws.order("PO-2001"), { number: "ZZ/1", qty: 120 }, { supplierName: field("Zenith Traders"), supplierGstin: field("36AAZCB0000R1ZA") });
  const unknown = ws.receive(reading);
  expect(unknown).toMatchObject({ outcome: "held", failed: ["R3"], sentence: "Zenith Traders isn't on our supplier list." });
  expect(unknown.checks.find((check) => check.rule === "R9")).toMatchObject({ status: "not_run", sentence: "Not checked: we don't know this supplier." });

  ws.vendors[0].approved = false;
  expect(ws.receive(invoiceFor(ws.order("PO-2001"), { number: "DF/2612", qty: 120 }))).toMatchObject({ outcome: "held", failed: ["R3"] });
});

test("an invoice dated in the future", () => {
  const ws = new Workspace();
  const decision = ws.receive(invoiceFor(ws.order("PO-2001"), { number: "DF/2612", qty: 120, date: "2027-12-28" }));
  expect(decision.headline).toBe("R1");
  expect(ws.act(decision.invoice, "asha", { type: "correct_field", field: "invoiceDate", value: "2026-12-28" }).outcome).toBe("approved");
});

// ---------------------------------------------------------------- questions and wording

/** Invoices that between them fail every rule. */
function everyKindOfStop(): Decision[] {
  const decisions: Decision[] = [];
  const random = seededRandom(3);
  for (const kind of Object.keys(HARMFUL)) for (let i = 0; i < 8; i++) {
    const start = goodInvoice(random);
    decisions.push(start.ws.receive(HARMFUL[kind](start, random)));
  }
  for (const settings of [{ financeSignoffAbove: 100 }, { maxInvoiceAgeDays: 1 }]) {
    const start = goodInvoice(random);
    Object.assign(start.ws.settings, settings);
    decisions.push(start.ws.receive({ ...start.reading, invoiceDate: field("2026-12-01") }));
  }
  for (const changes of [
    { docType: "proforma" }, { invoiceNumber: field(null) }, { buyerName: field(null), buyerGstin: field(null) }, { currency: field(null) }, { supplierName: field("Zenith"), supplierGstin: field(null) },
    { supplierGstin: field(null) }, { poNumber: field(null) }, { poNumber: field("PO-1") }, { bankAccount: field(OTHER_ACCOUNT) }, { invoiceDate: field("2027-01-05") }, { total: field(0) },
  ]) {
    const { ws, reading } = goodInvoice(random);
    decisions.push(ws.receive({ ...reading, ...changes } as Reading));
  }
  const rejects = new Workspace();
  rejects.receipts = rejects.receipts.filter((receipt) => receipt.poNumber !== "PO-2004");
  rejects.deliver("PO-2004", 95, { rejectedQty: 5 });
  decisions.push(rejects.receive(invoiceFor(rejects.order("PO-2004"), { number: "NOS-370", qty: 100 })));

  const smallRise = new Workspace();
  decisions.push(smallRise.receive(invoiceFor(smallRise.order("PO-2012"), { number: "DF/2641", qty: 80, price: 1262.5 })));
  const over = new Workspace();
  decisions.push(over.receive(invoiceFor(over.order("PO-2003"), { number: "CFS/083", price: 350000 })));
  const copy = new Workspace();
  const reading = invoiceFor(copy.order("PO-2004"), { number: "NOS-355", qty: 60 });
  decisions.push(copy.receive({ ...reading, bankAccount: field(OTHER_ACCOUNT) }), copy.receive(reading), copy.receive({ ...reading, invoiceNumber: field("NOS-356"), invoiceDate: field("2026-12-27") }));
  return decisions;
}

const stops = everyKindOfStop();

test("the sample of stopped invoices covers every rule", () => {
  expect(new Set(stops.flatMap((decision) => decision.failed)).size).toBe(17);
});

test("every stopped invoice has a question for the right person, with a way out", () => {
  for (const { question, headline, sentence, outcome } of stops) {
    expect(outcome).toBe(ruleInfo(headline!).ifNot);
    expect(question, sentence).toMatchObject({ rule: headline });
    expect(question!.choices.some((choice) => choice.action.type === "reject")).toBe(true);
    for (const { action } of question!.choices) {
      const roles = ROLES_FOR[action.type];
      // The one exception: the receiver sees the credit note button, which the AP reviewer records.
      expect(roles === "anyone" || roles.includes(question!.role) || action.type === "credit_note", `${headline} ${action.type}`).toBe(true);
    }
  }
});

test("nobody is ever asked to approve a duplicate, a missing receipt or a wrong tax number", () => {
  const allowed: Record<string, Action["type"][]> = {
    R6: ["reject"], R4: ["reject"], R5: ["reject"], R3: ["reject"],
    R9: ["assign_delivery", "credit_note", "confirm_service", "reject"],
    R11: ["bank_misprint", "bank_genuine", "reject"],
  };
  for (const { question, headline } of stops) {
    for (const { action } of question!.choices) if (allowed[headline!]) expect(allowed[headline!]).toContain(action.type);
  }
});

test("sentences are plain: no forbidden words, no emoji, no unfinished values", () => {
  for (const { sentence, question, checks } of stops) {
    for (const text of [sentence, question!.text, ...question!.choices.map((choice) => choice.label), ...checks.map((check) => check.sentence)]) {
      expect(text).not.toMatch(/\bpaid\b|\bclears?\b|\p{Extended_Pictographic}/iu);
      expect(text).not.toMatch(/\b(undefined|null|NaN|Infinity)\b/);
      expect(text.trim()).not.toBe("");
    }
  }
});

test("the catalog and the headline order list the same 17 rules", () => {
  expect([...HEADLINE_ORDER].sort()).toEqual(RULES.map((rule) => rule.id).sort());
  expect(RULES).toHaveLength(17);
});

test("the facts are never changed, and the same facts give the same answer", () => {
  const freeze = (value: unknown): void => {
    if (value && typeof value === "object") { Object.freeze(value); Object.values(value).forEach(freeze); }
  };
  const ws = new Workspace();
  const { invoice } = ws.receive(invoiceFor(ws.order("PO-2004"), { number: "NOS-355", qty: 100 }));
  ws.act(invoice, "asha", { type: "credit_note", number: "CN-1", lineNo: 1, qty: 5 });
  const facts: Facts = structuredClone(ws.factsFor(invoice));
  expect(facts.today).toBe(TODAY);
  freeze(facts);
  expect(evaluate(facts)).toEqual(evaluate(facts));
});
