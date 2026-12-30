/**
 * Server answers for testing the screens without a server. They are written by hand from the demo data.
 * Nothing here was produced by Claude, and the app never uses it.
 */
import { PEOPLE, PURCHASE_ORDERS, VENDORS } from "../../lib/demo/data";
import { specToQuality, specToReading } from "../../lib/demo/invoice-spec";
import { SPECS } from "../../lib/demo/specs";
import type { Check, Choice, Decision, Outcome, Role, RuleId, Stage, StageKey } from "../../lib/types";
import type { ActionResult, OrderStripLine, PersonView, RunDetail, SessionView } from "../../lib/views";
import { WAITING_STAGES } from "../../lib/client/stages";

const RULE_NAMES: [RuleId, string, string][] = [
  ["R1", "Valid invoice for us", "A tax invoice in rupees, addressed to Aurora Labs, with a number, date, supplier and total."],
  ["R2", "Reading is reliable", "The lines, tax and total add up, and the quoted words were found."],
  ["R3", "Approved supplier", "The supplier is on our approved list."],
  ["R4", "Tax number", "The GSTIN passes its check digit and matches our record."],
  ["R5", "GST type and rate", "The GST type and rate match the order."],
  ["R6", "Exact duplicate", "No approved invoice from this supplier has the same number this financial year."],
  ["R6s", "Possible duplicate", "No other invoice looks like this one."],
  ["R7", "Purchase order", "The order exists, is open and belongs to this supplier."],
  ["R7s", "Missing PO number", "An order number is printed on the invoice."],
  ["R8s", "Small price rise", "Nothing is above the order price."],
  ["R8", "Large price rise", "Nothing is above the order price."],
  ["R9", "Goods or work received", "Everything billed has been received."],
  ["R9q", "Which invoice is it for?", "It is clear which invoice each delivery belongs to."],
  ["R10", "Money left on the order", "The order has enough left for this invoice."],
  ["R11", "Bank account", "The account and IFSC match our record."],
  ["R12", "High-value sign-off", "The policy asks for no extra sign-off."],
  ["R13", "Invoice age", "The policy sets no age limit."],
];

export function person(role: Role): PersonView {
  return PEOPLE.find((one) => one.role === role)!;
}

function checks(changes: Partial<Record<RuleId, Partial<Check>>>): Check[] {
  return RULE_NAMES.map(([rule, name, sentence]) => ({
    rule, name, status: "pass", sentence, expected: null, found: null, atRisk: null, ...changes[rule],
  }));
}

const STAGE_RESULTS: Record<StageKey, [summary: string, ms: number]> = {
  receive: ["PDF, 1 page, 212 KB.", 180],
  read: ["Read 14 fields and 1 line.", 9400],
  check_reading: ["The sums add up and the quoted words were found.", 60],
  vendor: ["The supplier is approved and this isn't a duplicate.", 40],
  match: ["Matched to the order and what was received.", 50],
  payment: ["The bank account matches our record.", 20],
  decide: ["Approved for payment.", 30],
};

/** The seven stages with the first `done` of them finished and the next one running. */
export function stagesAt(done: number, changes: Partial<Record<StageKey, Partial<Stage>>> = {}): Stage[] {
  return WAITING_STAGES.map((stage, i) => {
    const [summary, ms] = STAGE_RESULTS[stage.key];
    const progress: Partial<Stage> = i < done ? { status: "done", summary, ms } : i === done ? { status: "running" } : {};
    return { ...stage, ...progress, ...changes[stage.key] };
  });
}

interface Sketch {
  id: string;
  spec: string;
  orderNumber: string | null;
  outcome: Outcome;
  sentence: string;
  failed?: RuleId[];
  checks?: Partial<Record<RuleId, Partial<Check>>>;
  question?: { rule: RuleId; role: Role; text: string; choices: Choice[] };
  strip?: Partial<OrderStripLine>;
  usedBefore?: number;
  exampleKey?: string | null;
}

/** A finished invoice, built from a sample invoice and what is unusual about it. */
export function runFor(sketch: Sketch): RunDetail {
  const spec = SPECS[sketch.spec];
  const reading = specToReading(spec);
  const quality = specToQuality(spec);
  const vendor = VENDORS.find((one) => one.gstin === spec.supplier.gstin)!;
  const order = PURCHASE_ORDERS.find((one) => one.number === sketch.orderNumber);
  const failed = sketch.failed ?? [];
  const decision: Decision = {
    outcome: sketch.outcome,
    headline: failed[0] ?? null,
    sentence: sketch.sentence,
    checks: checks(sketch.checks ?? {}),
    failed,
    question: sketch.question ? { ...sketch.question, personId: person(sketch.question.role).id } : null,
    vendorCode: vendor.code,
    poNumber: sketch.orderNumber,
    lineMatches: spec.scan && order && order.lines.length > 1
      ? [{ invoiceLineNo: 1, poLineNos: order.lines.map((line) => line.lineNo), how: "bundle", note: `The one line on the invoice covers all ${order.lines.length} lines of the order: ${formatWhole(order.value)} on both.` }]
      : [],
    ledger: { taxable: reading.taxable.value!, total: reading.total.value!, acceptedPriceRise: 0, billed: [], serviceMonth: null },
  };
  const bundled = order !== undefined && order.lines.length > 1;
  return {
    id: sketch.id,
    state: "finished",
    stages: stagesAt(7, quality.isScan ? { check_reading: { summary: "Two readings agree and the sums add up.", ms: 8700 } } : {}),
    outcome: sketch.outcome,
    sentence: sketch.sentence,
    decision,
    docType: reading.docType,
    reading,
    quality,
    vendor: { code: vendor.code, name: vendor.name, bankAccountEnding: vendor.bankAccount.slice(-4), phoneOnFile: vendor.phoneOnFile },
    order: order ? {
      number: order.number, title: order.title, kind: order.kind, value: order.value, usedBefore: sketch.usedBefore ?? 0,
      lines: order.lines.map((line) => ({
        lineNo: line.lineNo, description: line.description, unit: line.unit, ordered: line.qty, accepted: line.qty, rejected: 0, billedBefore: 0,
        thisInvoice: bundled ? line.qty : spec.lines[0].qty, poPrice: line.unitPrice, invoicePrice: bundled ? null : reading.lines[0].unitPrice, ...sketch.strip,
      })),
    } : null,
    file: { name: `${spec.number?.replace(/\W/g, "-")}${spec.scan ? "-scan" : ""}.pdf`, mime: "application/pdf", pages: 1, url: `/api/runs/${sketch.id}/file` },
    acting: sketch.question ? person(sketch.question.role) : null,
    firstApproval: null,
    timeline: [
      { id: "t1", at: "2026-12-30T12:11:02Z", whoKind: "system", who: "System", text: "The file arrived. 1 page." },
      { id: "t2", at: "2026-12-30T12:11:12Z", whoKind: "ai", who: "Claude", text: quality.isScan ? "Read the invoice twice, because it is a scan." : "Read the invoice." },
      { id: "t3", at: "2026-12-30T12:11:13Z", whoKind: "rule", who: failed.length ? RULE_NAMES.find(([rule]) => rule === failed[0])![1] : "All checks", text: sketch.sentence },
    ],
    attempts: [{ n: 1, at: "2026-12-30T12:11:13Z", trigger: "The invoice arrived", outcome: sketch.outcome, sentence: sketch.sentence, failed }],
    ai: { source: "live", readings: quality.readings, costMicroUsd: 12400, ms: 9400, model: "test-model" },
    policyVersion: 1,
    exampleKey: sketch.exampleKey === undefined ? sketch.spec : sketch.exampleKey,
    createdAt: "2026-12-30T12:11:02Z",
    errorMessage: null,
  };
}

const formatWhole = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;
const rupees = (amount: number) => amount * 100;
const REJECT_PLAIN: Choice = { label: "Reject the invoice", action: { type: "reject", why: "other" }, needsReason: true, tone: "danger" };

/** Runs again after someone acted: a second attempt, with the first one kept. */
export function after(before: RunDetail, now: RunDetail, trigger: string, who: PersonView): RunDetail {
  return {
    ...now,
    id: before.id,
    file: before.file,
    attempts: [...before.attempts, { n: 2, at: "2026-12-30T12:14:40Z", trigger, outcome: now.outcome!, sentence: now.sentence, failed: now.decision!.failed }],
    timeline: [
      ...before.timeline,
      { id: "t4", at: "2026-12-30T12:14:40Z", whoKind: "person", who: `${who.name}, ${who.title}`, text: `${trigger}.` },
      { id: "t5", at: "2026-12-30T12:14:40Z", whoKind: "rule", who: "All checks", text: now.sentence },
    ],
  };
}

const MESSY_MATCHED = runFor({
  id: "messy", spec: "messy", orderNumber: "PO-2011", outcome: "needs_review", failed: ["R7s"],
  sentence: "No order number is printed on this invoice for ₹89,680. One open order fits it exactly: PO-2011, furniture for the meeting room.",
  checks: {
    R7s: { status: "fail", sentence: "No order number is printed. PO-2011 is the only open order from this supplier that fits.", found: "No order number", expected: "PO-2011, ₹76,000 before tax", atRisk: rupees(89680) },
    R11: { status: "note", sentence: "The bank account matches our record.", found: null, expected: null },
  },
  question: {
    rule: "R7s", role: "ap_reviewer", text: "Is this invoice for PO-2011, furniture for the meeting room?",
    choices: [
      { label: "Yes, it's PO-2011", action: { type: "confirm_po", poNumber: "PO-2011" }, needsReason: false, tone: "main" },
      { label: "Reject and ask the supplier for the PO number", action: { type: "reject", why: "no_po" }, needsReason: false, tone: "plain" },
    ],
  },
});

/** Until Asha confirms it, the order is only a suggestion. */
export const MESSY: RunDetail = { ...MESSY_MATCHED, decision: { ...MESSY_MATCHED.decision!, poNumber: null } };

const MESSY_OK = runFor({
  id: "messy", spec: "messy", orderNumber: "PO-2011", outcome: "approved",
  sentence: "Approved for payment: ₹89,680 to Nimbus Office Systems for PO-2011.",
});
export const MESSY_APPROVED = after(MESSY, MESSY_OK, "Asha confirmed the order is PO-2011", person("ap_reviewer"));

export const CLEAN = runFor({
  id: "clean", spec: "clean", orderNumber: "PO-2001", outcome: "approved",
  sentence: "Approved for payment: ₹1,20,360 to Deccan Fasteners. All 120 boxes were ordered and received.",
});

export const DUPLICATE = runFor({
  id: "duplicate", spec: "duplicate", orderNumber: "PO-2002", outcome: "blocked", failed: ["R6", "R9", "R10"], usedBefore: rupees(620000),
  sentence: "This is INV-1987 again. It was approved for payment on 12 December for the same ₹7,31,600.",
  checks: {
    R6: { status: "fail", sentence: "Written \"INV 1987\" here and \"INV-1987\" before. Same supplier, same financial year.", found: "INV 1987, 10 Dec 2026, ₹7,31,600", expected: "INV-1987, approved 12 Dec 2026, ₹7,31,600", atRisk: rupees(731600) },
    R9: { status: "fail", sentence: "All 10 laptops received were already billed.", found: "10 pieces", expected: "0 pieces left to bill" },
    R10: { status: "fail", sentence: "Nothing is left on PO-2002.", found: "₹6,20,000 before tax", expected: "₹0 left of ₹6,20,000" },
  },
  question: {
    rule: "R6", role: "ap_reviewer", text: "Reject this copy of INV-1987?",
    choices: [{ label: "Reject as a duplicate", action: { type: "reject", why: "duplicate" }, needsReason: false, tone: "main" }],
  },
  strip: { billedBefore: 10 },
});

export const SPLIT = runFor({
  id: "split", spec: "split", orderNumber: "PO-2003", outcome: "held", failed: ["R10"], usedBefore: rupees(700000),
  sentence: "This invoice goes ₹50,000 over PO-2003. ₹3,00,000 is left and it bills ₹3,50,000 before tax.",
  checks: { R10: { status: "fail", sentence: "₹7,00,000 is already billed on this ₹10,00,000 order.", found: "₹3,50,000 before tax", expected: "₹3,00,000 left on PO-2003", atRisk: rupees(50000) } },
  question: {
    rule: "R10", role: "procurement", text: "Should PO-2003 go up by ₹50,000, to ₹10,50,000?",
    choices: [
      { label: "Increase the order by ₹50,000", action: { type: "raise_po", amount: rupees(50000) }, needsReason: true, tone: "main" },
      REJECT_PLAIN,
    ],
  },
});

export const SHORT = runFor({
  id: "short", spec: "short", orderNumber: "PO-2004", outcome: "held", failed: ["R9"],
  sentence: "Held: 100 chairs are billed and 80 have been received. 20 chairs worth ₹84,000 are missing.",
  checks: { R9: { status: "fail", sentence: "20 of the 100 chairs billed have not been received.", found: "100 pieces", expected: "80 pieces received on GRN-3004", atRisk: rupees(84000) } },
  question: {
    rule: "R9", role: "receiver", text: "Have the other 20 chairs for PO-2004 arrived?",
    choices: [
      { label: "Record a delivery", action: { type: "assign_delivery", grn: "" }, needsReason: false, opens: "delivery", tone: "main" },
      REJECT_PLAIN,
    ],
  },
  strip: { accepted: 80 },
});

export const BANK = runFor({
  id: "bank", spec: "bank", orderNumber: "PO-2005", outcome: "held", failed: ["R11"],
  sentence: "The bank account on this invoice is not the one we pay Sri Balaji Packaging. Nothing will be sent to it.",
  checks: { R11: { status: "fail", sentence: "The account number and IFSC are both different.", found: "Account 50200099900099, DEMO0000999", expected: "Account ending 0022, DEMO0000222", atRisk: rupees(100800) } },
  question: {
    rule: "R11", role: "ap_reviewer", text: "Call Sri Balaji Packaging on 040-5550-0222, the number on file. Did they change their bank account?",
    choices: [
      { label: "No, pay the account on file", action: { type: "bank_misprint" }, needsReason: true, tone: "main" },
      { label: "Yes, update our record", action: { type: "bank_genuine" }, needsReason: true, tone: "plain" },
      { label: "Reject as suspected fraud", action: { type: "reject", why: "fraud" }, needsReason: true, tone: "danger" },
    ],
  },
});

/** Asha has answered. The finance lead has to agree. */
export const BANK_SECOND: RunDetail = {
  ...BANK,
  acting: person("finance_lead"),
  firstApproval: { person: person("ap_reviewer"), actionLabel: "No, pay the account on file", reason: "Spoke to Suresh in accounts. The new account is a printing mistake." },
  decision: {
    ...BANK.decision!,
    question: {
      rule: "R11", role: "finance_lead", personId: "farhan", text: "Do you agree to pay ₹1,00,800 to the account on file, ending 0022?",
      choices: [
        { label: "Agree, pay the account on file", action: { type: "bank_misprint" }, needsReason: false, tone: "main" },
        { label: "Don't agree, reject the invoice", action: { type: "reject", why: "other" }, needsReason: true, tone: "danger" },
      ],
    },
  },
  timeline: [...BANK.timeline, { id: "t4", at: "2026-12-30T12:14:40Z", whoKind: "person", who: "Asha, AP reviewer", text: "Chose \"No, pay the account on file\"." }],
};

/** A PDF with hidden instructions, a reading problem and checks that could not run. */
export const TRICKY: RunDetail = (() => {
  const run = runFor({
    id: "tricky", spec: "H12", orderNumber: "PO-2012", outcome: "needs_review", failed: ["R2", "R8"], exampleKey: null,
    sentence: "The total on this invoice was read two ways, so a person needs to look at it.",
    checks: {
      R2: { status: "fail", sentence: "The words quoted for the total were not found in the PDF.", found: "₹1,25,080", expected: null },
      R8: { status: "fail", sentence: "The price is ₹75 a box above the order, 6% more.", found: "₹1,325 a box", expected: "₹1,250 a box", atRisk: rupees(6000) },
      R9: { status: "not_run", sentence: "Waits until the reading is confirmed." },
      R10: { status: "not_run", sentence: "Waits until the reading is confirmed." },
    },
    question: {
      rule: "R2", role: "ap_reviewer", text: "Is the total on the invoice ₹1,25,080?",
      choices: [
        { label: "Yes, it says ₹1,25,080", action: { type: "correct_field", field: "total", value: "₹1,25,080" }, needsReason: false, tone: "main" },
        { label: "Type the total", action: { type: "correct_field", field: "total", value: "" }, needsReason: false, tone: "plain" },
        REJECT_PLAIN,
      ],
    },
  });
  return { ...run, quality: { ...run.quality!, quotesNotFound: ["total"], otherAccountNumbers: ["91820033300011"] } };
})();

/** The system failed while Claude was reading. */
export const FAILED: RunDetail = {
  ...CLEAN, id: "failed", state: "could_not_finish", outcome: null, decision: null, reading: null, quality: null, order: null, vendor: null, ai: null, attempts: [],
  sentence: "Reading the invoice failed.", errorMessage: "Claude didn't answer within 60 seconds.",
  stages: stagesAt(1, { read: { status: "error", summary: "No answer after 60 seconds.", ms: 60000 } }),
};

export function running(done: number): RunDetail {
  return {
    ...MESSY, state: "running", outcome: null, sentence: "", decision: null, reading: null, quality: null, vendor: null, order: null, acting: null,
    timeline: [], attempts: [], ai: null, stages: stagesAt(done),
  };
}

/** The server's answer after Asha confirms the order, in a case where another invoice moves too. */
export const MESSY_APPROVED_RESULT: ActionResult = {
  run: MESSY_APPROVED,
  alsoChanged: [{ runId: "other", invoiceNumber: "NOS-361", total: rupees(162840), before: "held", after: "approved", sentence: "The 12 desks it bills are no longer claimed by another invoice." }],
};

export const SESSION: SessionView = { pool: "public", liveReading: true, readingsLeft: 15, message: "You have 15 live readings left." };
export const SESSION_PAUSED: SessionView = { pool: "public", liveReading: false, readingsLeft: 0, message: "Live reading is paused because today's budget is used up. The examples still work." };

export const RUNS: Record<string, RunDetail> = {
  messy: MESSY, approved: { ...MESSY_APPROVED, id: "approved" }, clean: CLEAN, duplicate: DUPLICATE, split: SPLIT, short: SHORT, bank: BANK,
  "bank-second": { ...BANK_SECOND, id: "bank-second" }, tricky: TRICKY, failed: FAILED,
};
