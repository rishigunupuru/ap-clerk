/** What the API sends to the screens. The screens never query the database themselves. */
import type {
  Decision, DocType, Outcome, Paise, PolicySettings, PoLine, Reading, ReadingQuality, Role, RuleId, RunState, Stage,
} from "./types";

export interface PersonView { id: string; name: string; title: string; role: Role }

/** A row in the queue and in past runs. */
export interface RunListItem {
  id: string;
  vendorName: string | null;
  invoiceNumber: string | null;
  poNumber: string | null;
  total: Paise | null;
  state: RunState;
  outcome: Outcome | null;
  headline: RuleId | null;
  sentence: string;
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

export interface RunDetail {
  id: string;
  state: RunState;
  stages: Stage[];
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
  needsYou: RunListItem[];
  past: RunListItem[];
  figures: {
    processed: number;
    /** Approved without any person acting. */
    approvedAlone: number;
    heldForChecking: Paise;
    duplicatesStopped: Paise;
    medianSeconds: number | null;
    aiCostMicroUsd: number;
  };
  /** Why invoices stopped, most common first. */
  whyStopped: { rule: RuleId; name: string; count: number; amount: Paise }[];
}

export interface OrderView {
  number: string;
  title: string;
  vendorName: string;
  kind: "goods" | "service";
  value: Paise;
  status: "open" | "closed";
  lines: (PoLine & { accepted: number; rejected: number; billedApproved: number })[];
  receipts: { grn: string; challanNo: string | null; receivedOn: string; recordedBy: string; lines: { lineNo: number; acceptedQty: number; rejectedQty: number; unit: string }[] }[];
  /** Approved for payment so far, before tax and without accepted price rises. */
  approvedValue: Paise;
  invoices: RunListItem[];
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

export interface DeliveryResult { grn: string; changed: ChangedRun[]; order: OrderView }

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
  tested: number;
  changes: { runId: string; invoiceNumber: string | null; vendorName: string | null; total: Paise | null; before: Outcome; after: Outcome; sentence: string }[];
  /** Rules in this policy that no past invoice exercised, so the test says nothing about them. */
  untested: string[];
}

export interface PolicyPage { live: PolicyVersionView; draft: PolicyVersionView | null; test: PolicyTest | null; sample: string }

/** Goods or work accepted but not yet approved for payment. A draft for finance to review. */
export interface MonthEndView {
  asOf: string;
  total: Paise;
  rows: {
    poNumber: string; vendorName: string; what: string; quantity: string; amount: Paise;
    /** Why it isn't approved yet. */
    why: string; runId: string | null;
  }[];
  notIncluded: string[];
}

export interface SessionView {
  pool: "public" | "reviewer" | "owner" | "testing";
  liveReading: boolean;
  readingsLeft: number | null;
  message: string | null;
}
