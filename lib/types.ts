/**
 * The shared vocabulary of AP Clerk.
 * Every module speaks in these types, so read this file first.
 *
 * Money is always a whole number of paise. Dates are "YYYY-MM-DD". Months are "YYYY-MM".
 */

export type Paise = number;

// ---------------------------------------------------------------- reference data

export interface Company {
  name: string;
  address: string;
  gstin: string;
  stateCode: string;
}

export interface Vendor {
  code: string;
  name: string;
  aliases: string[];
  address: string;
  gstin: string;
  stateCode: string;
  bankAccount: string;
  ifsc: string;
  /** The number we call to verify a bank change. Never the one printed on the invoice. */
  phoneOnFile: string;
  approved: boolean;
}

export interface PoLine {
  lineNo: number;
  itemCode: string;
  description: string;
  hsn: string;
  unit: string;
  qty: number;
  unitPrice: Paise;
  /** GST rate agreed on the order, in percent. */
  gstRate: number;
}

export interface PurchaseOrder {
  number: string;
  vendorCode: string;
  kind: "goods" | "service";
  title: string;
  /** Pre-tax value, including any increases approved later. */
  value: Paise;
  status: "open" | "closed";
  createdOn: string;
  lines: PoLine[];
}

/** Goods received note: what our own receiver counted and accepted. */
export interface Receipt {
  grn: string;
  poNumber: string;
  /** The supplier's delivery challan number. It links a delivery to an invoice. */
  challanNo: string | null;
  receivedOn: string;
  recordedBy: string;
  lines: ReceiptLine[];
}

export interface ReceiptLine {
  lineNo: number;
  unit: string;
  /** What the supplier's challan claims. A claim, not proof. */
  challanQty: number | null;
  acceptedQty: number;
  rejectedQty: number;
}

/** For services there are no goods to count, so the order's owner confirms the month's work. */
export interface ServiceConfirmation {
  poNumber: string;
  month: string;
  amount: Paise;
  confirmedBy: string;
}

// ---------------------------------------------------------------- what Claude reads

/** One value read from the document, with the words it came from. */
export interface Field<T> {
  value: T | null;
  /** The exact words on the page. Null when nothing was found. */
  source: string | null;
  page: number | null;
}

export type DocType = "tax_invoice" | "credit_note" | "proforma" | "delivery_challan" | "other";

export interface ReadLine {
  lineNo: number;
  description: string;
  itemCode: string | null;
  hsn: string | null;
  unit: string | null;
  qty: number | null;
  /** Price per unit before tax. If the invoice prints tax-inclusive prices, code converts them. */
  unitPrice: Paise | null;
  /** Line amount before tax. */
  amount: Paise | null;
  gstRate: number | null;
  source: string | null;
  page: number | null;
}

export interface Reading {
  docType: DocType;
  invoiceNumber: Field<string>;
  invoiceDate: Field<string>;
  currency: Field<string>;
  supplierName: Field<string>;
  supplierGstin: Field<string>;
  buyerName: Field<string>;
  buyerGstin: Field<string>;
  poNumber: Field<string>;
  challanNumbers: Field<string>[];
  /** Month the service was done in, for service invoices. */
  serviceMonth: Field<string>;
  bankAccount: Field<string>;
  ifsc: Field<string>;
  pricesIncludeTax: boolean;
  lines: ReadLine[];
  taxable: Field<Paise>;
  cgst: Field<Paise>;
  sgst: Field<Paise>;
  igst: Field<Paise>;
  roundOff: Field<Paise>;
  total: Field<Paise>;
}

/** Names of the fields that decide whether money moves. Scans are read twice and compared on these. */
export type CriticalField =
  | "invoiceNumber"
  | "invoiceDate"
  | "supplierGstin"
  | "poNumber"
  | "bankAccount"
  | "taxable"
  | "total";

export interface Disagreement {
  field: CriticalField;
  first: string | null;
  second: string | null;
}

/** How far the reading can be trusted. Worked out by code, never by asking Claude how sure it is. */
export interface ReadingQuality {
  /** True when the file has no text layer (a scan or photo). */
  isScan: boolean;
  pages: number;
  readings: 1 | 2;
  /** Fields whose quoted words were not found in the PDF's own text. Digital PDFs only. */
  quotesNotFound: string[];
  /** Fields where two independent readings differ. Scans only. */
  disagreements: Disagreement[];
  /** Account-like numbers printed in the PDF that were not returned as the bank account. */
  otherAccountNumbers: string[];
  /** Phrases in the PDF that try to instruct a reader, e.g. "approve this invoice". */
  instructionText: string[];
}

export interface AiUsage {
  model: string;
  purpose: "read" | "second_read" | "policy";
  inputTokens: number;
  outputTokens: number;
  /** Millionths of a US dollar. */
  costMicroUsd: number;
  ms: number;
}

export interface ReadResult {
  reading: Reading;
  quality: ReadingQuality;
  usage: AiUsage[];
  /** "saved" means an earlier real Claude reading of the same file was reused. */
  source: "live" | "saved";
}

// ---------------------------------------------------------------- people

export type Role = "ap_reviewer" | "receiver" | "buyer" | "finance_lead" | "procurement" | "tax";

export interface Person {
  id: string;
  name: string;
  role: Role;
  /** Shown in the interface, e.g. "AP reviewer". */
  title: string;
}

// ---------------------------------------------------------------- policy

/** The five things a company may tune. Limits can be tightened, never loosened past the defaults. */
export interface PolicySettings {
  /** A price rise up to this percent, and within the rupee limit, needs one person. Beyond it, two. */
  smallPriceRisePct: number;
  /** Total of small price rises allowed per purchase order. */
  smallPriceRisePerPo: Paise;
  /** What happens when the invoice has no PO number. */
  missingPo: "ask" | "reject";
  /** Invoices above this total also need the finance lead. Null means no extra sign-off. */
  financeSignoffAbove: Paise | null;
  /** Invoices older than this many days go to a person. Null means no age limit. */
  maxInvoiceAgeDays: number | null;
}

// ---------------------------------------------------------------- facts: everything the rules may look at

export type Outcome = "approved" | "held" | "needs_review" | "blocked" | "rejected";

/** Another invoice in the same workspace, reduced to what the rules need. */
export interface OtherInvoice {
  runId: string;
  /** Order of arrival. Smaller is older. */
  seq: number;
  sha256: string;
  vendorCode: string | null;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  poNumber: string | null;
  outcome: Outcome | null;
  taxable: Paise;
  total: Paise;
  /** Amount above PO prices that people accepted. */
  acceptedPriceRise: Paise;
  /** Billed quantity per PO line, net of credit notes. */
  billed: { lineNo: number; qty: number }[];
  challanNumbers: string[];
  serviceMonth: string | null;
}

/** One decision made by a person. The list is append-only. */
export interface HumanDecision {
  id: string;
  action: Action;
  personId: string;
  personName: string;
  role: Role;
  at: string;
}

export interface LineMatch {
  invoiceLineNo: number;
  /** PO line numbers this invoice line covers. A bundled line covers every line of the order. */
  poLineNos: number[];
  how: "item_code" | "description" | "bundle" | "none";
  note: string;
}

export interface Facts {
  runId: string;
  seq: number;
  sha256: string;
  /** Today's date in India. Passed in so tests are repeatable. */
  today: string;
  company: Company;
  settings: PolicySettings;
  reading: Reading;
  quality: ReadingQuality;
  /** Vendors in the workspace. */
  vendors: Vendor[];
  /** This vendor's purchase orders (all of them, open and closed), once the vendor is known. */
  purchaseOrders: PurchaseOrder[];
  receipts: Receipt[];
  serviceConfirmations: ServiceConfirmation[];
  /** Every other active invoice of this vendor, plus any invoice made from the identical file. */
  others: OtherInvoice[];
  decisions: HumanDecision[];
  /** Accounts we had on file for this supplier before two people agreed to change them. */
  previousAccounts?: string[];
}

// ---------------------------------------------------------------- the decision

export type RuleId =
  | "R1" | "R2" | "R3" | "R4" | "R5"
  | "R6" | "R6s" | "R7" | "R7s" | "R8" | "R8s"
  | "R9" | "R9q" | "R10" | "R11" | "R12" | "R13";

export type CheckStatus = "pass" | "fail" | "note" | "not_run";

export interface Check {
  rule: RuleId;
  /** Plain name, e.g. "Goods received". */
  name: string;
  status: CheckStatus;
  /** One plain sentence with the numbers in it. */
  sentence: string;
  /** What our records say. */
  expected: string | null;
  /** What the invoice says. */
  found: string | null;
  /** Money that would be wrong if this were ignored. */
  atRisk: Paise | null;
}

/** The one question put to one person. */
export interface Question {
  rule: RuleId;
  role: Role;
  personId: string;
  text: string;
  /** Buttons to offer, in order. The first is the usual answer. */
  choices: Choice[];
}

export interface Choice {
  label: string;
  action: Action;
  /** Ask for a typed reason before sending. */
  needsReason: boolean;
  /** "delivery" opens the delivery form instead of sending the action. */
  opens?: "delivery";
  tone: "main" | "plain" | "danger";
}

export interface Decision {
  outcome: Outcome;
  headline: RuleId | null;
  /** One sentence saying what happened and why. */
  sentence: string;
  /** Every rule, in reading order, including the ones that passed. */
  checks: Check[];
  /** Rules that stopped the invoice, most important first. */
  failed: RuleId[];
  question: Question | null;
  vendorCode: string | null;
  poNumber: string | null;
  lineMatches: LineMatch[];
  /** What this invoice takes from the order if approved. */
  ledger: {
    taxable: Paise;
    total: Paise;
    acceptedPriceRise: Paise;
    billed: { lineNo: number; qty: number }[];
    serviceMonth: string | null;
  };
}

// ---------------------------------------------------------------- what people can do

export type EditableField =
  | "invoiceNumber" | "invoiceDate" | "supplierGstin" | "poNumber" | "bankAccount" | "taxable" | "total"
  | "cgst" | "sgst" | "igst" | "buyerName" | "buyerGstin" | "currency";

export type Action =
  | { type: "confirm_po"; poNumber: string }
  | { type: "correct_field"; field: EditableField; value: string; reason?: string }
  /** The words in the file that give orders to the reader were expected. */
  | { type: "accept_text"; reason?: string }
  | { type: "accept_price"; reason?: string }
  | { type: "raise_po"; amount: Paise; reason?: string }
  | { type: "not_duplicate"; reason?: string }
  | { type: "replace_earlier"; runId: string }
  | { type: "bank_misprint"; reason?: string }
  | { type: "bank_genuine"; reason?: string }
  | { type: "confirm_service"; month: string; amount: Paise }
  | { type: "finance_signoff"; reason?: string }
  | { type: "accept_age"; reason?: string }
  | { type: "assign_delivery"; grn: string }
  | { type: "credit_note"; number: string; lineNo: number; qty: number }
  | { type: "reject"; why: "duplicate" | "fraud" | "no_po" | "wrong_invoice" | "other"; reason?: string };

export type ActionType = Action["type"];

// ---------------------------------------------------------------- runs

export type StageKey = "receive" | "read" | "check_reading" | "vendor" | "match" | "payment" | "decide";
export type StageStatus = "waiting" | "running" | "done" | "attention" | "error" | "skipped";

export interface Stage {
  key: StageKey;
  name: string;
  status: StageStatus;
  /** One plain sentence. */
  summary: string | null;
  ms: number | null;
}

export type RunState = "running" | "finished" | "could_not_finish";

/** One line of the live stream from POST /api/runs (newline-delimited JSON). */
export type StreamEvent =
  | { type: "run"; runId: string; fileName: string; index: number; count: number }
  | { type: "stage"; runId: string; stage: Stage }
  | { type: "done"; runId: string; state: RunState; outcome: Outcome | null; sentence: string }
  | { type: "error"; runId: string | null; message: string };
