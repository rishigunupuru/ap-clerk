/**
 * A small workspace for the rule tests, built from the demo records.
 * It does the few things the service layer does around the rules: remembers outcomes and applies two-person changes.
 */
import { COMPANY, DEFAULT_SETTINGS, PAST_INVOICES, PEOPLE, PURCHASE_ORDERS, RECEIPTS, SERVICE_CONFIRMATIONS, VENDORS } from "@/lib/demo/data";
import { evaluate } from "@/lib/rules";
import { twoPeople } from "@/lib/rules/decisions";
import type {
  Action, Decision, Facts, Field, HumanDecision, OtherInvoice, Outcome, Person, PolicySettings, PurchaseOrder, Reading, ReadingQuality, ReadLine, Receipt,
} from "@/lib/types";

export const TODAY = "2026-12-30";
export const rupees = (amount: number) => Math.round(amount * 100);
export const OTHER_ACCOUNT = "50200099900099";

export function field<T>(value: T | null): Field<T> {
  return { value, source: value === null ? null : String(value), page: value === null ? null : 1 };
}

export const GOOD_QUALITY: ReadingQuality = {
  isScan: false, pages: 1, readings: 1, quotesNotFound: [], disagreements: [], otherAccountNumbers: [], instructionText: [],
};
export const SCAN_QUALITY: ReadingQuality = { ...GOOD_QUALITY, isScan: true, readings: 2 };

// ---------------------------------------------------------------- invoices

export interface LineSpec { description?: string; itemCode?: string | null; unit?: string | null; qty: number | null; /** In rupees. */ price: number | null; amount?: number }

interface InvoiceSpec {
  number: string | null;
  date?: string;
  /** For a one-line order: just the quantity, and the price if it isn't the order's. */
  qty?: number;
  price?: number;
  lines?: LineSpec[];
  gstRate?: number;
}

/** What a perfect reader returns for a correct invoice against this order. Tests then change one thing. */
export function invoiceFor(order: PurchaseOrder, spec: InvoiceSpec, changes: Partial<Reading> = {}): Reading {
  const vendor = VENDORS.find((v) => v.code === order.vendorCode)!;
  const item = order.lines[0];
  const gstRate = spec.gstRate ?? item.gstRate;
  const specs = spec.lines ?? [{ qty: spec.qty ?? 1, price: spec.price ?? item.unitPrice / 100 }];
  const lines = specs.map((line, i): ReadLine => ({
    lineNo: i + 1,
    description: line.description ?? item.description,
    itemCode: line.itemCode === undefined ? (line.description ? null : item.itemCode) : line.itemCode,
    hsn: item.hsn,
    unit: line.unit === undefined ? item.unit : line.unit,
    qty: line.qty,
    unitPrice: line.price === null ? null : rupees(line.price),
    amount: rupees(line.amount ?? (line.qty ?? 1) * (line.price ?? 0)),
    gstRate, source: null, page: 1,
  }));
  const taxable = lines.reduce((sum, line) => sum + line.amount!, 0);
  const sameState = vendor.stateCode === COMPANY.stateCode;
  const half = Math.round((taxable * gstRate) / 200);
  const igst = Math.round((taxable * gstRate) / 100);
  const date = spec.date ?? "2026-12-28";
  return {
    docType: "tax_invoice",
    invoiceNumber: field(spec.number), invoiceDate: field(date), currency: field("INR"),
    supplierName: field(vendor.name), supplierGstin: field(vendor.gstin),
    buyerName: field(COMPANY.name), buyerGstin: field(COMPANY.gstin),
    poNumber: field(order.number), challanNumbers: [],
    serviceMonth: field(order.kind === "service" ? date.slice(0, 7) : null),
    bankAccount: field(vendor.bankAccount), ifsc: field(vendor.ifsc),
    pricesIncludeTax: false, lines, taxable: field(taxable),
    cgst: field(sameState ? half : null), sgst: field(sameState ? half : null), igst: field(sameState ? null : igst),
    roundOff: field<number>(null), total: field(taxable + (sameState ? 2 * half : igst)),
    ...changes,
  };
}

// ---------------------------------------------------------------- the workspace

export interface TestInvoice {
  runId: string;
  seq: number;
  sha256: string;
  reading: Reading;
  quality: ReadingQuality;
  decisions: HumanDecision[];
  result: Decision | null;
}

export class Workspace {
  orders = structuredClone(PURCHASE_ORDERS);
  vendors = structuredClone(VENDORS);
  receipts = structuredClone(RECEIPTS);
  confirmations = structuredClone(SERVICE_CONFIRMATIONS);
  settings: PolicySettings = { ...DEFAULT_SETTINGS };
  previousAccounts: string[] = [];
  invoices: TestInvoice[] = [];
  history: OtherInvoice[] = PAST_INVOICES.map((past, i) => ({
    runId: past.key, seq: i + 1, sha256: past.key, vendorCode: past.vendorCode, invoiceNumber: past.number, invoiceDate: past.date,
    poNumber: past.poNumber, outcome: "approved", taxable: past.taxable, total: past.total, acceptedPriceRise: 0, billed: past.billed,
    challanNumbers: [], serviceMonth: past.serviceMonth,
  }));

  order(number: string): PurchaseOrder {
    return this.orders.find((order) => order.number === number)!;
  }

  /** Adds an order for tests that need their own, with everything still to be delivered. */
  addOrder(number: string, vendorCode: string, qty: number, price: number): PurchaseOrder {
    const like = this.orders.find((order) => order.vendorCode === vendorCode && order.kind === "goods" && order.status === "open")!;
    const order = { ...structuredClone(like), number, value: rupees(qty * price), lines: [{ ...like.lines[0], qty, unitPrice: rupees(price) }] };
    this.orders.push(order);
    return order;
  }

  deliver(poNumber: string, acceptedQty: number, options: { challanNo?: string; rejectedQty?: number; unit?: string; grn?: string } = {}): string {
    const { challanNo = null, rejectedQty = 0, unit = this.order(poNumber).lines[0].unit } = options;
    const grn = options.grn ?? `GRN-${4000 + this.receipts.length}`;
    const receipt: Receipt = { grn, poNumber, challanNo, receivedOn: TODAY, recordedBy: "Ravi", lines: [{ lineNo: 1, unit, challanQty: null, acceptedQty, rejectedQty }] };
    this.receipts.push(receipt);
    return grn;
  }

  /** Adds an invoice without checking it yet. */
  add(reading: Reading, options: { quality?: ReadingQuality; sha256?: string } = {}): TestInvoice {
    const seq = 100 + this.invoices.length;
    const invoice = { runId: `run-${seq}`, seq, sha256: options.sha256 ?? `file-${seq}`, reading, quality: options.quality ?? GOOD_QUALITY, decisions: [], result: null };
    this.invoices.push(invoice);
    return invoice;
  }

  check(invoice: TestInvoice): Decision {
    invoice.result = evaluate(this.factsFor(invoice));
    return invoice.result;
  }

  /** Adds an invoice and checks it. */
  receive(reading: Reading, options: { quality?: ReadingQuality; sha256?: string } = {}): Decision & { invoice: TestInvoice } {
    const invoice = this.add(reading, options);
    return { ...this.check(invoice), invoice };
  }

  /** Records what a person decided, without checking the invoice again. */
  note(invoice: TestInvoice, personId: string, action: Action): Person {
    const person = PEOPLE.find((p) => p.id === personId)!;
    invoice.decisions.push({ id: `d${invoice.decisions.length}`, action, personId, personName: person.name, role: person.role, at: TODAY });
    return person;
  }

  /** A person acts, the service applies what two people agreed, and the invoice is checked again. */
  act(invoice: TestInvoice, personId: string, action: Action): Decision {
    const person = this.note(invoice, personId, action);
    const { second } = twoPeople(invoice.decisions, [action.type]);
    const isSecond = second === invoice.decisions.at(-1);
    if (action.type === "raise_po" && isSecond) this.order(invoice.result!.poNumber!).value += action.amount;
    if (action.type === "bank_genuine" && isSecond) {
      const vendor = this.vendors.find((v) => v.code === invoice.result!.vendorCode)!;
      this.previousAccounts.push(vendor.bankAccount);
      vendor.bankAccount = invoice.reading.bankAccount.value!;
    }
    if (action.type === "confirm_service") this.confirmations.push({ poNumber: invoice.result!.poNumber!, month: action.month, amount: action.amount, confirmedBy: person.name });
    if (action.type === "replace_earlier") this.invoices.find((other) => other.runId === action.runId)!.result!.outcome = "rejected";
    return this.check(invoice);
  }

  /** Checks every invoice that isn't settled, in the given order, until nothing changes. */
  settle(order: number[] = this.invoices.map((_, i) => i)): (Outcome | null)[] {
    const outcomes = () => this.invoices.map((invoice) => invoice.result?.outcome ?? null);
    for (let round = 0; round < 10; round++) {
      const before = outcomes().join();
      for (const i of order) if (this.invoices[i].result?.outcome !== "approved") this.check(this.invoices[i]);
      if (outcomes().join() === before) return outcomes();
    }
    throw new Error("The outcomes never settled");
  }

  factsFor(invoice: TestInvoice): Facts {
    const { runId, seq, sha256, reading, quality, decisions } = invoice;
    return {
      runId, seq, sha256, today: TODAY, company: COMPANY, settings: this.settings, reading, quality, vendors: this.vendors,
      purchaseOrders: this.orders, receipts: this.receipts, serviceConfirmations: this.confirmations, decisions,
      previousAccounts: this.previousAccounts,
      others: [...this.history, ...this.invoices.filter((other) => other !== invoice).map(asOther)],
    };
  }
}

/** What the rules may know about another invoice. */
function asOther(invoice: TestInvoice): OtherInvoice {
  const { runId, seq, sha256, reading, decisions, result } = invoice;
  const assigned = decisions.flatMap((d) => (d.action.type === "assign_delivery" ? [d.action.grn] : []));
  return {
    runId, seq, sha256, vendorCode: result?.vendorCode ?? null, invoiceNumber: reading.invoiceNumber.value, invoiceDate: reading.invoiceDate.value,
    poNumber: result?.poNumber ?? null, outcome: result?.outcome ?? null,
    taxable: result?.ledger.taxable ?? 0, total: result?.ledger.total ?? 0, acceptedPriceRise: result?.ledger.acceptedPriceRise ?? 0,
    billed: result?.ledger.billed ?? [], serviceMonth: result?.ledger.serviceMonth ?? null,
    challanNumbers: [...reading.challanNumbers.flatMap((challan) => challan.value ?? []), ...assigned],
  };
}

/** Every order in which the items can be taken. */
export function permutations(items: number[]): number[][] {
  if (items.length < 2) return [items];
  return items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]));
}

/** Random numbers that are the same on every run, so a failure can be repeated. */
export function seededRandom(seed: number) {
  let state = seed;
  const next = () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
  return { next, whole: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)), pick: <T>(items: T[]): T => items[Math.floor(next() * items.length)] };
}
