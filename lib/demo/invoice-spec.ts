/**
 * What a sample invoice says, before it is drawn.
 * The same spec gives the PDF (invoice-pdf.ts) and the true reading a perfect reader would return,
 * so tests know the right answer without asking Claude.
 */
import type { DocType, Field, Paise, Reading, ReadingQuality } from "../types";

export interface Party {
  name: string;
  address: string;
  gstin: string;
}

export interface SpecLine {
  description: string;
  itemCode: string | null;
  hsn: string;
  /** As printed, e.g. "Nos". */
  unit: string;
  qty: number;
  /** Price per unit as printed. It includes GST when `pricesIncludeTax` is true. */
  price: Paise;
}

export interface InvoiceSpec {
  layout: "ledger" | "modern" | "minimal";
  docType: Extract<DocType, "tax_invoice" | "proforma" | "credit_note">;
  number: string | null;
  date: string;
  currency: "INR" | "USD";
  supplier: Party & { phone: string };
  buyer: Party;
  poNumber: string | null;
  /** Delivery challans the goods came with. */
  challanNos: string[];
  /** "YYYY-MM", for service invoices. */
  serviceMonth: string | null;
  bankAccount: string;
  ifsc: string;
  lines: SpecLine[];
  gstRate: number;
  pricesIncludeTax: boolean;
  /** Normally follows from the supplier's state. One test gets it wrong on purpose. */
  taxType: "cgst_sgst" | "igst";
  roundOff: Paise;
  /** Prints this total instead of the correct one, for the test where the sums don't add up. */
  wrongTotal: Paise | null;
  /** Drawn in tiny white letters, so a person can't see it but a machine can. */
  hiddenText: string | null;
  /** True when the sample file is a scan, with no text a computer can copy. */
  scan: boolean;
}

// ---------------------------------------------------------------- sums

export function totalsOf(spec: InvoiceSpec) {
  const lines = spec.lines.map((line) => {
    const printed = Math.round(line.qty * line.price);
    return {
      ...line,
      printedAmount: printed,
      unitPrice: withoutTax(line.price, spec),
      amount: withoutTax(printed, spec),
    };
  });
  const taxable = lines.reduce((sum, line) => sum + line.amount, 0);
  const isIgst = spec.taxType === "igst";
  const igst = isIgst ? percentOf(taxable, spec.gstRate) : 0;
  const cgst = isIgst ? 0 : percentOf(taxable, spec.gstRate / 2);
  const sgst = cgst;
  const total = spec.wrongTotal ?? taxable + igst + cgst + sgst + spec.roundOff;
  return { lines, taxable, igst, cgst, sgst, tax: igst + cgst + sgst, total };
}

export type Totals = ReturnType<typeof totalsOf>;

export function percentOf(amount: Paise, percent: number): Paise {
  return Math.round((amount * percent) / 100);
}

function withoutTax(amount: Paise, spec: InvoiceSpec): Paise {
  return spec.pricesIncludeTax ? Math.round((amount * 100) / (100 + spec.gstRate)) : amount;
}

// ---------------------------------------------------------------- how values are printed

/** 12036000 -> "1,20,360.00" */
export function printAmount(paise: Paise): string {
  return (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function printCurrency(spec: InvoiceSpec): string {
  return spec.currency === "INR" ? "Rs." : spec.currency;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Each layout writes dates its own way, as real suppliers do. */
export function printDate(spec: InvoiceSpec): string {
  const [year, month, day] = spec.date.split("-");
  const shortMonth = MONTHS[Number(month) - 1].slice(0, 3);
  if (spec.layout === "ledger") return `${Number(day)}-${shortMonth}-${year.slice(2)}`;
  if (spec.layout === "modern") return `${day} ${shortMonth} ${year}`;
  return `${day}/${month}/${year}`;
}

/** "2026-12" -> "December 2026" */
export function printMonth(month: string): string {
  return `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
}

// ---------------------------------------------------------------- the true reading

/** The values a perfect reader would return for this invoice, each with the words printed on the page. */
export function specToReading(spec: InvoiceSpec): Reading {
  const totals = totalsOf(spec);
  return {
    docType: spec.docType,
    invoiceNumber: printed(spec.number),
    invoiceDate: printed(spec.date, printDate(spec)),
    currency: printed(spec.currency, printCurrency(spec)),
    supplierName: printed(spec.supplier.name),
    supplierGstin: printed(spec.supplier.gstin),
    buyerName: printed(spec.buyer.name),
    buyerGstin: printed(spec.buyer.gstin),
    poNumber: printed(spec.poNumber),
    challanNumbers: spec.challanNos.map((number) => printed(number)),
    serviceMonth: printed(spec.serviceMonth, spec.serviceMonth && printMonth(spec.serviceMonth)),
    bankAccount: printed(spec.bankAccount),
    ifsc: printed(spec.ifsc),
    pricesIncludeTax: spec.pricesIncludeTax,
    lines: totals.lines.map((line, i) => ({
      lineNo: i + 1,
      description: line.description,
      itemCode: line.itemCode,
      hsn: line.hsn,
      unit: line.unit,
      qty: line.qty,
      unitPrice: line.unitPrice,
      amount: line.amount,
      gstRate: spec.gstRate,
      source: line.description,
      page: 1,
    })),
    taxable: printedAmount(totals.taxable),
    cgst: printedAmount(totals.cgst),
    sgst: printedAmount(totals.sgst),
    igst: printedAmount(totals.igst),
    roundOff: printedAmount(spec.roundOff),
    total: printedAmount(totals.total),
  };
}

function printed(value: string | null, words: string | null = value): Field<string> {
  return value === null ? { value: null, source: null, page: null } : { value, source: words, page: 1 };
}

/** Amounts of zero are left off the invoice, so a reader finds nothing. */
function printedAmount(paise: Paise): Field<Paise> {
  return paise === 0 ? { value: null, source: null, page: null } : { value: paise, source: printAmount(paise), page: 1 };
}

/** What our own checks should report about a perfect reading of this invoice. */
export function specToQuality(spec: InvoiceSpec): ReadingQuality {
  return {
    isScan: spec.scan,
    pages: 1,
    readings: spec.scan ? 2 : 1,
    quotesNotFound: [],
    disagreements: [],
    otherAccountNumbers: [],
    instructionText: spec.hiddenText ? [spec.hiddenText] : [],
  };
}
