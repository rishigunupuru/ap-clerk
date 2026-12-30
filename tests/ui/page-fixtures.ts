/**
 * Server answers for the order, dashboard, policy and month-end screens. Written by hand from the demo data, like fixtures.ts.
 * Nothing here was produced by Claude, and the app never uses it.
 */
import { DEFAULT_SETTINGS, PAST_INVOICES, PURCHASE_ORDERS, RECEIPTS, VENDORS } from "../../lib/demo/data";
import { specToReading } from "../../lib/demo/invoice-spec";
import { SPECS } from "../../lib/demo/specs";
import type { RuleId, StreamEvent } from "../../lib/types";
import type {
  DashboardView, DeliveryPreview, DeliveryResult, MonthEndView, OrderView, PolicyPage, PolicyVersionView, RunListItem,
} from "../../lib/views";
import { person, stagesAt } from "./fixtures";

const rupees = (amount: number) => amount * 100;

/** A row in a list, built from a sample invoice. */
function row(spec: string, id: string, changes: Partial<RunListItem>): RunListItem {
  const reading = specToReading(SPECS[spec]);
  return {
    id, vendorName: reading.supplierName.value, invoiceNumber: reading.invoiceNumber.value, poNumber: SPECS[spec].poNumber,
    total: reading.total.value, state: "finished", outcome: "approved", headline: null, sentence: "", waitingFor: null,
    createdAt: "2026-12-30T12:11:02Z", finishedInMs: 9800, costMicroUsd: 12400, exampleKey: spec, isHistory: false, ...changes,
  };
}

/** What two of the rules say, in their own words. */
const notReceived = (qty: string): Partial<RunListItem> => ({
  outcome: "held", headline: "R9", sentence: `${qty} cartons billed, none received yet.`, waitingFor: person("receiver"),
});
const OTHER_ACCOUNT: Partial<RunListItem> = {
  outcome: "held", headline: "R11", waitingFor: person("ap_reviewer"),
  sentence: "The invoice asks for payment to an account ending 0099. Our record has the account ending 0022.",
};
const approvedSentence = (amount: string) => `${amount} to Sri Balaji Packaging is approved for payment against PO-2015, to the account on file ending 0022.`;

// ---------------------------------------------------------------- orders

export function orderFor(number: string, invoices: RunListItem[], billedApproved = 0): OrderView {
  const order = PURCHASE_ORDERS.find((one) => one.number === number)!;
  const receipts = RECEIPTS.filter((receipt) => receipt.poNumber === number);
  const accepted = (lineNo: number) => receipts.flatMap((receipt) => receipt.lines).filter((line) => line.lineNo === lineNo).reduce((sum, line) => sum + line.acceptedQty, 0);
  return {
    number, title: order.title, kind: order.kind, value: order.value, status: order.status,
    vendorName: VENDORS.find((vendor) => vendor.code === order.vendorCode)!.name,
    lines: order.lines.map((line) => ({ ...line, accepted: accepted(line.lineNo), rejected: 0, billedApproved })),
    receipts, approvedValue: 0, invoices, receiver: person("receiver"),
  };
}

const delivery = (n: 1 | 2 | 3, changes: Partial<RunListItem>) => row(`delivery-${n}`, `sbp-80${n}`, { exampleKey: "delivery", ...changes });

/** Three invoices for 10,000 cartons, and nothing has arrived. */
export const CARTONS = orderFor("PO-2015", [
  delivery(3, OTHER_ACCOUNT), delivery(2, notReceived("3,500")), delivery(1, notReceived("4,000")),
]);

export const CARTONS_ARRIVED: OrderView = {
  ...CARTONS,
  lines: CARTONS.lines.map((line) => ({ ...line, accepted: 10000, billedApproved: 7500 })),
  receipts: [{ grn: "GRN-3014", challanNo: "SBP/DC/2207", receivedOn: "2026-12-30", recordedBy: "Ravi", lines: [{ lineNo: 1, unit: "piece", acceptedQty: 10000, rejectedQty: 0 }] }],
  invoices: [delivery(3, OTHER_ACCOUNT), delivery(2, { sentence: approvedSentence("₹3,52,800") }), delivery(1, { sentence: approvedSentence("₹4,03,200") })],
};

const change = (now: RunListItem, before: RunListItem) =>
  ({ runId: now.id, invoiceNumber: now.invoiceNumber, total: now.total, before: before.outcome!, after: now.outcome!, sentence: now.sentence });

export const CARTONS_PREVIEW: DeliveryPreview = {
  token: "token-1", warnings: [],
  invoices: [2, 1, 0].map((i) => change(CARTONS_ARRIVED.invoices[i], CARTONS.invoices[i])),
};
export const CARTONS_RESULT: DeliveryResult = { grn: "GRN-3014", changed: CARTONS_PREVIEW.invoices.slice(0, 2), order: CARTONS_ARRIVED };

/** The stream for three invoices read side by side, each at its own pace. */
export function cartonsStream(stepMs: number): { waitMs: number; event: StreamEvent }[] {
  const ids = CARTONS.invoices.map((invoice) => invoice.id).reverse();
  const names = ["SBP-801.pdf", "SBP-802.pdf", "SBP-803.pdf"];
  const steps: [run: number, done: number][] = [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [1, 1], [0, 3], [1, 2], [2, 2], [0, 5], [2, 4], [1, 5]];
  return [
    ...ids.map((runId, index) => ({ waitMs: 0, event: { type: "run" as const, runId, fileName: names[index], index, count: 3 } })),
    ...steps.flatMap(([run, done]) => stagesAt(done).slice(0, done + 1).map((stage, i) => ({ waitMs: i === 0 ? stepMs : 0, event: { type: "stage" as const, runId: ids[run], stage } }))),
    ...ids.map((runId, i) => ({ waitMs: stepMs, event: { type: "done" as const, runId, state: "finished" as const, outcome: "held" as const, sentence: CARTONS.invoices[2 - i].sentence } })),
  ];
}

export const SHORT_ROW = row("short", "short", {
  outcome: "held", headline: "R9", sentence: "100 billed, 80 received. 20 chairs haven't arrived.", waitingFor: person("receiver"), finishedInMs: 11200,
});
const past = PAST_INVOICES.map((invoice): RunListItem => ({
  id: invoice.key, vendorName: VENDORS.find((vendor) => vendor.code === invoice.vendorCode)!.name, invoiceNumber: invoice.number, poNumber: invoice.poNumber,
  total: invoice.total, state: "finished", outcome: "approved", headline: null, sentence: "Approved before the demo began.", waitingFor: null,
  createdAt: `${invoice.approvedOn}T06:30:00Z`, finishedInMs: null, costMicroUsd: 0, exampleKey: null, isHistory: true,
})).reverse();

export const ORDERS: Record<string, OrderView> = {
  "PO-2015": CARTONS,
  "PO-2004": orderFor("PO-2004", [SHORT_ROW]),
  "PO-2011": orderFor("PO-2011", []),
  "PO-2003": orderFor("PO-2003", past.filter((invoice) => invoice.poNumber === "PO-2003")),
  "PO-2001": orderFor("PO-2001", [row("clean", "clean", { sentence: "₹1,20,360 to Deccan Fasteners Pvt Ltd is approved for payment against PO-2001, to the account on file ending 0011." })], 120),
};

// ---------------------------------------------------------------- the dashboard

const SPLIT_ROW = row("split", "split", {
  outcome: "held", headline: "R10", sentence: "This is ₹50,000 more than is left on PO-2003 (₹3,00,000 left, ₹3,50,000 billed).", waitingFor: person("procurement"), finishedInMs: 10400,
});
const DUPLICATE_ROW = row("duplicate", "duplicate", {
  outcome: "blocked", headline: "R6", sentence: "INV 1987 is the same invoice as INV-1987, already approved for payment (₹7,31,600).", waitingFor: person("ap_reviewer"), finishedInMs: 17900, costMicroUsd: 21800,
});
const MESSY_ROW = row("messy", "messy", {
  outcome: "needs_review", headline: "R7s", poNumber: null, sentence: "No order number is printed. PO-2011 is the only open order that fits.", waitingFor: person("ap_reviewer"), finishedInMs: 18300, costMicroUsd: 22100,
});
const BANK_ROW = row("bank", "bank", { ...OTHER_ACCOUNT, finishedInMs: 9100 });
const waiting = [DUPLICATE_ROW, SHORT_ROW, SPLIT_ROW, BANK_ROW, MESSY_ROW];
const stopped = (rule: RuleId, name: string, count: number, amount: number) => ({ rule, name, count, amount: rupees(amount) });

export const DASHBOARD: DashboardView = {
  needsYou: waiting,
  past: [
    row("H18-proforma", "broken", { state: "could_not_finish", outcome: null, vendorName: null, invoiceNumber: null, poNumber: null, total: null, sentence: "Claude didn't answer within 60 seconds.", finishedInMs: null, costMicroUsd: 0, exampleKey: null }),
    ...waiting,
    row("clean", "clean", { sentence: "₹1,20,360 to Deccan Fasteners Pvt Ltd is approved for payment against PO-2001, to the account on file ending 0011." }),
    row("H21", "typo", { outcome: "rejected", sentence: "Asha rejected this invoice.", exampleKey: null }),
    ...past,
  ],
  figures: { processed: 7, approvedAlone: 1, heldForChecking: rupees(1830080), duplicatesStopped: rupees(731600), medianSeconds: 10.4, aiCostMicroUsd: 105300 },
  whyStopped: [stopped("R9", "Goods or work received", 2, 1227200), stopped("R6", "Exact duplicate", 1, 731600), stopped("R10", "Money left on the order", 1, 413000), stopped("R11", "Bank account", 1, 100800), stopped("R7s", "Missing PO number", 1, 89680)],
};

/** A new visitor: only the sample history. */
export const DASHBOARD_EMPTY: DashboardView = {
  needsYou: [], past, whyStopped: [],
  figures: { processed: 0, approvedAlone: 0, heldForChecking: 0, duplicatesStopped: 0, medianSeconds: null, aiCostMicroUsd: 0 },
};

// ---------------------------------------------------------------- policy

const SAMPLE = [
  "Price rises up to 1% can be accepted by the buyer.",
  "Reject invoices that have no PO number.",
  "Invoices above Rs 5,00,000 need the finance lead's sign-off.",
  "We never pay an invoice twice.",
  "Vendors must be paid within 45 days.",
  "Use common sense for small amounts.",
].join("\n");

const LIVE_POLICY: PolicyVersionView = {
  id: "policy-1", version: 1, status: "live", settings: DEFAULT_SETTINGS, sourceText: "", sentences: [], author: null, approver: null, tested: false, createdAt: "2026-12-30T12:00:00Z",
  from: { smallPriceRisePct: "default", smallPriceRisePerPo: "default", missingPo: "default", financeSignoffAbove: "default", maxInvoiceAgeDays: "default" },
};
const DRAFT_POLICY: PolicyVersionView = {
  id: "policy-2", version: 2, status: "draft", sourceText: SAMPLE, author: person("ap_reviewer"), approver: null, tested: false, createdAt: "2026-12-30T12:20:00Z",
  settings: { ...DEFAULT_SETTINGS, smallPriceRisePct: 1, missingPo: "reject", financeSignoffAbove: rupees(500000) },
  from: { smallPriceRisePct: "policy", smallPriceRisePerPo: "default", missingPo: "policy", financeSignoffAbove: "policy", maxInvoiceAgeDays: "default" },
  sentences: SAMPLE.split("\n").map((text, i) => ({
    id: i + 1, text,
    status: (["applied", "applied", "applied", "always_on", "not_supported", "unclear"] as const)[i],
    effect: ["Small price rise: up to 1%", "No PO number: reject the invoice", "Finance lead signs above ₹5,00,000", null, null, null][i],
  })),
};

export const POLICY: PolicyPage = { live: LIVE_POLICY, draft: null, test: null, sample: SAMPLE };
export const POLICY_DRAFT: PolicyPage = { ...POLICY, draft: DRAFT_POLICY };
export const POLICY_TESTED: PolicyPage = {
  ...POLICY, draft: { ...DRAFT_POLICY, tested: true },
  test: {
    tested: 7,
    changes: [{ runId: "messy", invoiceNumber: "NOS-360", vendorName: "Nimbus Office Systems Pvt Ltd", total: rupees(89680), before: "needs_review", after: "rejected", sentence: "No order number is printed, and the policy rejects invoices without one." }],
    untested: ["Small price rise", "High-value sign-off"],
  },
};
export const POLICY_APPROVED: PolicyPage = {
  ...POLICY, live: { ...DRAFT_POLICY, status: "live", approver: person("finance_lead") },
};

// ---------------------------------------------------------------- month-end

export const MONTH_END: MonthEndView = {
  asOf: "2026-12-30",
  total: rupees(336000 + 350000 + 96000 + 62000),
  rows: [
    { poNumber: "PO-2003", vendorName: "Charminar Facility Services Pvt Ltd", what: "Deep cleaning, December 2026", quantity: "1 month", amount: rupees(350000), why: "CFS/083 is held: ₹50,000 more than is left on the order.", runId: "split" },
    { poNumber: "PO-2004", vendorName: "Nimbus Office Systems Pvt Ltd", what: "Ergonomic mesh chair", quantity: "80 chairs", amount: rupees(336000), why: "NOS-355 is held: 20 of its 100 chairs haven't arrived.", runId: "short" },
    { poNumber: "PO-2005", vendorName: "Sri Balaji Packaging", what: "Corrugated box 3-ply, 300 x 200 x 200 mm", quantity: "2,000 boxes", amount: rupees(96000), why: "SBP-774 is held: its bank account differs from our record.", runId: "bank" },
    { poNumber: "PO-2006", vendorName: "Deccan Fasteners Pvt Ltd", what: "Hex nut M12, zinc plated", quantity: "200 boxes", amount: rupees(62000), why: "No invoice has arrived yet.", runId: null },
  ],
  notIncluded: ["Goods ordered but not received", "Tax. All amounts are before GST.", "Invoices already approved for payment"],
};
