/** One row for each value Claude read: the value, the words it came from, and how code confirmed it. */
import { formatDate } from "@/lib/client/format";
import { formatMoney } from "@/lib/money";
import { monthName } from "@/lib/rules/words";
import { whatTheyDid } from "@/lib/service/action-words";
import type { EditableField, Field, ReadLine, Reading } from "@/lib/types";
import type { RunDetail } from "@/lib/views";

export interface FieldRow {
  key: string;
  label: string;
  /** Null when nothing is printed. */
  value: string | null;
  words: string | null;
  page: number | null;
  /** In one or two words, for the last column. */
  proof: { kind: "confirmed" | "doubt" | "none"; text: string };
}

/** The fields that code confirms, see lib/reading/quality.ts. Digital PDFs also have the three tax amounts confirmed. */
const CONFIRMED_IN_SCANS = ["invoiceNumber", "invoiceDate", "supplierGstin", "poNumber", "bankAccount", "taxable", "total"];
const CONFIRMED_IN_PDFS = [...CONFIRMED_IN_SCANS, "cgst", "sgst", "igst"];
/** These are listed even when nothing is printed, because a missing one matters. */
const ALWAYS_LISTED = ["invoiceNumber", "invoiceDate", "poNumber", "taxable", "total", "bankAccount"];

export function fieldRows(run: RunDetail): FieldRow[] {
  const { reading } = run;
  if (!reading) return [];
  const inMoney = (paise: number) => formatMoney(paise, reading.currency.value);

  function row<T>(key: string, label: string, field: Field<T>, write: (value: T) => string = String): FieldRow {
    return { key, label, value: field.value === null || field.value === "" ? null : write(field.value), words: field.source, page: field.page, proof: proofOf(key, run) };
  }
  return [
    row("supplierName", "Supplier", reading.supplierName),
    row("supplierGstin", "Supplier tax number", reading.supplierGstin),
    row("invoiceNumber", "Invoice number", reading.invoiceNumber),
    row("invoiceDate", "Invoice date", reading.invoiceDate, formatDate),
    row("buyerName", "Billed to", reading.buyerName),
    row("buyerGstin", "Our tax number", reading.buyerGstin),
    row("poNumber", "PO number", reading.poNumber),
    ...reading.challanNumbers.map((challan, i) => row(`challan${i}`, "Delivery challan", challan)),
    row("serviceMonth", "Month of service", reading.serviceMonth, monthName),
    ...reading.lines.map((line) => lineRow(line, reading)),
    row("taxable", "Before tax", reading.taxable, inMoney),
    row("cgst", "CGST", reading.cgst, inMoney),
    row("sgst", "SGST", reading.sgst, inMoney),
    row("igst", "IGST", reading.igst, inMoney),
    row("roundOff", "Round-off", reading.roundOff, inMoney),
    row("total", "Total", reading.total, inMoney),
    row("bankAccount", "Bank account", reading.bankAccount),
    row("ifsc", "IFSC", reading.ifsc),
  ].filter(({ key, value }) => value !== null || ALWAYS_LISTED.includes(key));
}

/** "100 Nos at ₹4,200" */
function lineRow({ lineNo, qty, unit, unitPrice, amount, source, page }: ReadLine, { lines, currency }: Reading): FieldRow {
  const quantity = qty === null ? "" : `${qty.toLocaleString("en-IN")} ${unit ?? ""}`.trim();
  const price = unitPrice === null ? amount : unitPrice;
  return {
    key: `line${lineNo}`, label: lines.length === 1 ? "Invoice line" : `Line ${lineNo}`,
    value: [quantity, price !== null && formatMoney(price, currency.value)].filter(Boolean).join(" at ") || null,
    words: source, page, proof: NOT_COMPARED,
  };
}

const NOT_COMPARED: FieldRow["proof"] = { kind: "none", text: "Not compared" };

function proofOf(key: string, { reading, quality, timeline }: RunDetail): FieldRow["proof"] {
  if (!reading || !quality) return NOT_COMPARED;
  const list = quality.isScan ? CONFIRMED_IN_SCANS : CONFIRMED_IN_PDFS;
  if (!list.includes(key)) return NOT_COMPARED;

  const field = key as EditableField;
  const correction = whatTheyDid({ type: "correct_field", field, value: "" });
  const corrected = timeline.findLast((item) => item.whoKind === "person" && item.text.toLowerCase().startsWith(correction.toLowerCase()));
  if (corrected) return { kind: "confirmed", text: `Typed by ${corrected.who.split(",")[0]}` };

  const differs = quality.disagreements.find((one) => one.field === key);
  if (differs) return { kind: "doubt", text: `Differ: ${differs.first ?? "nothing"} and ${differs.second ?? "nothing"}` };
  if (quality.quotesNotFound.includes(key)) return { kind: "doubt", text: "Not found" };
  if (quality.isScan) return quality.readings === 2 ? { kind: "confirmed", text: "Agree" } : NOT_COMPARED;
  return reading[field].value ? { kind: "confirmed", text: "Found" } : NOT_COMPARED;
}
