/** What the API sends to the screens. The screens never query the database themselves. */
import type {
  CheckStatus, Decision, DocType, Outcome, Paise, PolicySettings, PoLine, Reading, ReadingQuality, Role, RuleId, RunState, Stage, StageKey,
} from "./types";

export interface PersonView { id: string; name: string; title: string; role: Role }

/** How many invoices, and what they add up to. */
export interface Total { count: number; amount: Paise }

/** One of the seven steps in a step bar. "not_needed" follows the step where an invoice was blocked or rejected. */
export interface StepView {
  key: StageKey;
  name: string;
  status: "passed" | "attention" | "waiting" | "running" | "failed" | "not_needed";
}

/** One invoice in a list. */
export interface RunListItem {
  id: string;
  vendorName: string | null;
  invoiceNumber: string | null;
  /** "2026-12-24". Null when no real date was read. */
  invoiceDate: string | null;
  poNumber: string | null;
  total: Paise | null;
  state: RunState;
  outcome: Outcome | null;
  headline: RuleId | null;
  /** The full sentence, for the invoice page. */
  sentence: string;
  /** The same in a few words, for a table row. */
  short: string;
  /** Always seven, in order. Empty for sample history, which was never run here. */
  steps: StepView[];
  /** The step with the main problem, counted from 1. Null when there is none. */
  stoppedAt: number | null;
  /** Nobody has to act on a blocked invoice, so this is null then. */
  waitingFor: PersonView | null;
  createdAt: string;
  finishedInMs: number | null;
  costMicroUsd: number;
  exampleKey: string | null;
  /** True for invoices approved before the demo began ("sample history"). */
  isHistory: boolean;
}

/** Ordered / received / already billed / this invoice, for one PO line. */
export interface OrderStripLine {
  lineNo: number;
  description: string;
  unit: string;
  ordered: number;
  accepted: number;
  rejected: number;
  billedBefore: number;
  thisInvoice: number;
  poPrice: Paise;
  invoicePrice: Paise | null;
}

export interface TimelineItem {
  id: string;
  at: string;
  whoKind: "ai" | "rule" | "person" | "system";
  who: string;
  text: string;
}

/** One evaluation of the invoice. Comparing two shows what changed. */
export interface AttemptView {
  n: number;
  at: string;
  trigger: string;
  outcome: Outcome;
  sentence: string;
  failed: RuleId[];
}

/** One row of the comparison table. Two rules about the same thing, such as R7 and R7s, share a row. */
export interface CheckView {
  rules: RuleId[];
  name: string;
  /** The more serious of its rules. "not_run" that waits for a person's answer has the result "Waiting". */
  status: CheckStatus;
  invoiceSays: string;
  recordSays: string;
  /** A word or two for the last column: "Match", "Asha to answer", "Waiting". */
  result: string;
  sentence: string;
  atRisk: Paise | null;
}

/** An open order that could belong to an invoice without a PO number. */
export interface SuggestedOrder {
  number: string;
  title: string;
  value: Paise;
  lines: { lineNo: number; description: string; qty: number; unit: string; amount: Paise }[];
  /** Why it fits. `fits` is false for something that speaks against it. */
  reasons: { fits: boolean; text: string }[];
}

/** The invoice this one is a copy of. */
export interface OriginalInvoice {
  runId: string;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  poNumber: string | null;
  total: Paise;
  outcome: Outcome | null;
  /** Null when the original isn't approved. */
  approvedAt: string | null;
  /** True when it has no page to open. */
  isHistory: boolean;
}

export interface RunDetail {
  id: string;
  state: RunState;
  stages: Stage[];
  /** The same seven steps as in the lists, so both always agree. */
  steps: StepView[];
  /** The step with the main problem, counted from 1. Null when there is none. */
  stoppedAt: number | null;
  /** The comparison table. Empty until the rules have run. */
  checks: CheckView[];
  /** Orders to choose from while no PO number is known. One or more. Empty otherwise. */
  suggestedOrders: SuggestedOrder[];
  duplicateOf: OriginalInvoice | null;
  outcome: Outcome | null;
  sentence: string;
  decision: Decision | null;
  docType: DocType | null;
  reading: Reading | null;
  quality: ReadingQuality | null;
  vendor: { code: string; name: string; bankAccountEnding: string; phoneOnFile: string } | null;
  order: { number: string; title: string; kind: "goods" | "service"; value: Paise; usedBefore: Paise; lines: OrderStripLine[] } | null;
  file: { name: string; mime: string; pages: number; url: string };
  /** Who the server says is acting next. Simulated people. */
  acting: PersonView | null;
  /** First approval of a two-person decision, if one is waiting for the second. */
  firstApproval: { person: PersonView; actionLabel: string; reason: string | null } | null;
  timeline: TimelineItem[];
  attempts: AttemptView[];
  ai: { source: "live" | "saved"; readings: number; costMicroUsd: number; ms: number; model: string } | null;
  policyVersion: number;
  /** An example, or "fool" for an invoice from "Try to fool it". */
  exampleKey: string | null;
  createdAt: string;
  errorMessage: string | null;
}

/** Another invoice whose outcome changed because of what just happened. */
export interface ChangedRun {
  runId: string;
  invoiceNumber: string | null;
  total: Paise | null;
  before: Outcome | null;
  after: Outcome;
  sentence: string;
}

export interface ActionResult { run: RunDetail; alsoChanged: ChangedRun[] }

export interface DashboardView {
  /** Every invoice of this demo: waiting for a person first, biggest amount first. Sample history isn't counted anywhere on this screen. */
  invoices: RunListItem[];
  needsPerson: Total & { people: (Total & { person: PersonView })[] };
  /** Adds up to the amounts in heldByReason. */
  held: Total;
  heldByReason: (Total & { rule: RuleId; reason: string; invoiceNumbers: string[] })[];
  /** Only outcomes that occur, in a fixed order. */
  byOutcome: (Total & { outcome: Outcome })[];
  /** Approved, and nobody had to answer a question about it. `of` is every decided invoice. */
  approvedWithoutHelp: Total & { of: number };
  duplicates: Total;
  /** From arrival to the first decision, oldest invoice first. `typicalSeconds` is the median. */
  timeToDecision: { typicalSeconds: number | null; invoices: { runId: string; invoiceNumber: string | null; seconds: number }[] };
  aiCostMicroUsd: number;
}

export const INVOICE_TABS = ["all", "needs_person", "approved", "blocked", "rejected", "history"] as const;
/** "all" is every invoice of this demo. Sample history has its own tab. */
export type InvoiceTab = (typeof INVOICE_TABS)[number];

/** GET /api/invoices?search=&tab= */
export interface InvoiceListView {
  invoices: RunListItem[];
  /** How many match the search on each tab. */
  counts: Record<InvoiceTab, number>;
}

/** GET /api/orders. Goods are counted in units, services in paise before tax. */
export interface OrderListItem {
  number: string;
  title: string;
  vendorName: string;
  kind: "goods" | "service";
  status: "open" | "closed";
  createdOn: string;
  value: Paise;
  /** "cartons". Null for a service. */
  unit: string | null;
  ordered: number;
  received: number;
  /** On invoices approved for payment. */
  billed: number;
  /** Waiting for a decision. `isConfirmed` is false while a person still has to say that this is its order. */
  openInvoices: { runId: string; invoiceNumber: string | null; total: Paise | null; outcome: Outcome; isConfirmed: boolean }[];
}

export interface OrderView {
  number: string;
  title: string;
  vendorName: string;
  kind: "goods" | "service";
  value: Paise;
  status: "open" | "closed";
  createdOn: string;
  lines: (PoLine & { accepted: number; rejected: number; billedApproved: number })[];
  receipts: { grn: string; challanNo: string | null; receivedOn: string; recordedBy: string; lines: { lineNo: number; acceptedQty: number; rejectedQty: number; unit: string }[] }[];
  /** Approved for payment so far, before tax and without accepted price rises. */
  approvedValue: Paise;
  /** `billed` is the quantity per order line, for the cartons column and the "how they were used" bars. */
  invoices: (RunListItem & { billed: { lineNo: number; qty: number }[] })[];
  receiver: PersonView;
}

export interface DeliveryInput {
  poNumber: string;
  challanNo: string | null;
  receivedOn: string;
  lines: { lineNo: number; unit: string; challanQty: number | null; acceptedQty: number; rejectedQty: number }[];
}

/** What would happen if this delivery were saved. Nothing is stored. */
export interface DeliveryPreview {
  /** Send this back when saving. If anything changed meanwhile, saving is refused. */
  token: string;
  warnings: string[];
  invoices: { runId: string; invoiceNumber: string | null; total: Paise | null; before: Outcome; after: Outcome; sentence: string }[];
}

export interface DeliveryResult {
  grn: string;
  /** Invoices whose outcome changed. */
  changed: ChangedRun[];
  /** Every open invoice on the order that was checked again, also those that stay as they were. */
  invoices: DeliveryPreview["invoices"];
  /** How long recording it and checking all of them again took. */
  ms: number;
  order: OrderView;
}

export interface PolicySentence {
  id: number;
  text: string;
  status: "applied" | "always_on" | "not_supported" | "unclear";
  /** Which setting it changed, in words. */
  effect: string | null;
}

export interface PolicyVersionView {
  id: string;
  version: number;
  status: "draft" | "live" | "old";
  settings: PolicySettings;
  /** For each setting: from the policy, or the default. */
  from: Record<keyof PolicySettings, "policy" | "default">;
  sentences: PolicySentence[];
  sourceText: string;
  author: PersonView | null;
  approver: PersonView | null;
  /** A draft can be approved only after it was tested on past invoices. */
  tested: boolean;
  createdAt: string;
}

export interface PolicyTest {
  /** All invoices the draft was tried on, sample history included. */
  tested: number;
  /** How many of them are sample history. */
  history: number;
  changes: {
    runId: string; invoiceNumber: string | null; vendorName: string | null; total: Paise | null;
    before: Outcome; after: Outcome; sentence: string; isHistory: boolean;
  }[];
  /** Rules in this policy that no past invoice exercised, so the test says nothing about them. */
  untested: string[];
}

export interface PolicyPage {
  live: PolicyVersionView;
  draft: PolicyVersionView | null;
  /** Every version, newest first. */
  versions: PolicyVersionView[];
  test: PolicyTest | null;
  sample: string;
}

/**
 * Goods accepted, or work confirmed, that isn't on an approved invoice yet. A draft journal for finance to review:
 * every row debits what was received and credits "Goods received, not invoiced". Nothing is booked.
 */
export interface MonthEndView {
  asOf: string;
  /** Always "draft". AP Clerk never posts. */
  status: "draft";
  /** "2026-12" */
  period: string;
  postingDate: string;
  /** The first day of the next month, when the entry should be reversed. */
  reversesOn: string;
  /** Before tax. Total debit and total credit. */
  total: Paise;
  creditAccount: string;
  rows: {
    poNumber: string; vendorName: string; what: string; quantity: string; amount: Paise;
    /** Why it isn't approved yet. */
    why: string; runId: string | null;
    /** The suggested line. The credit is always `creditAccount`, for the same amount. */
    debitAccount: string;
    /** "80 chairs x ₹4,200" */
    calculation: string;
    /** Receipts, or who confirmed the work. */
    evidence: string;
  }[];
  /** The rows added up per account to debit. */
  debits: { account: string; amount: Paise }[];
  notIncluded: string[];
}

export interface SessionView {
  pool: "public" | "reviewer" | "owner" | "testing";
  liveReading: boolean;
  readingsLeft: number | null;
  message: string | null;
  /** Invoices waiting for a person, for the number in the sidebar. */
  needsPerson: number;
}
