/**
 * Scores real Claude readings of invoices made by someone else against their published true values,
 * and writes the reading half of data/scores.json for the Accuracy page.
 * The invoices: https://huggingface.co/datasets/Divya52/indian-gst-invoices (CC BY 4.0, synthetic).
 * Usage: npx tsx scripts/score-reading.ts chosen.json folder-of-readings
 */
import { existsSync, readFileSync } from "node:fs";
import { basename, extname } from "node:path";
import type { InvoiceScore, ReadingScores } from "../lib/client/scores";
import { parseCode } from "../lib/reading/parse";
import type { Invoice } from "../lib/rules/invoice";
import { checkReading } from "../lib/rules/r2-reading";
import { cleanNumber, isValidGstin } from "../lib/text";
import type { ReadResult } from "../lib/types";
import { saveScores } from "./save-scores";

interface Truth {
  invoice_number: string;
  invoice_date: string;
  supplier: { gstin: string | null };
  buyer: { gstin: string | null };
  line_items: { quantity: number; rate: number; taxable_value: number }[];
  totals: { taxable_value: number; cgst: number | null; sgst: number | null; igst: number | null; grand_total: number };
}

/** One invoice of the public set. `label` holds the true values as JSON. */
interface Row extends Pick<InvoiceScore, "id" | "config" | "layout" | "level"> {
  file_name: string;
  attack?: string;
  label: string;
}

const FIELDS: ReadingScores["fields"] = [
  { name: "Invoice number", isAmount: false }, { name: "Date", isAmount: false },
  { name: "Supplier GSTIN", isAmount: false }, { name: "Buyer GSTIN", isAmount: false },
  { name: "Before tax", isAmount: true }, { name: "CGST", isAmount: true }, { name: "SGST", isAmount: true },
  { name: "IGST", isAmount: true }, { name: "Total", isAmount: true },
];
const paise = (amount: number | null) => Math.round((amount ?? 0) * 100);

const [chosenPath, folder] = process.argv.slice(2);
const invoices = (JSON.parse(readFileSync(chosenPath, "utf8")) as Row[]).map(score);
saveScores({
  reading: {
    source: "84 synthetic Indian GST invoices from a public set: 60 spread evenly over its layouts and scan qualities, and all 24 with planted instructions. We chose them by a fixed rule before reading any.",
    sourceUrl: "https://huggingface.co/datasets/Divya52/indian-gst-invoices",
    readBy: "Claude Haiku 5.5, then Claude Sonnet 5.6 for the second reading. All 84 are pictures, so each was read twice.",
    note: "This test led to two fixes, and the results include both. An invoice that shows a wrong GSTIN for us now goes to a person: before that, three of these mistakes got past our checks. And the word \"Unregistered\" is no longer taken for a GSTIN.",
    fields: FIELDS,
    invoices,
  },
});
console.log(`${invoices.filter((one) => one.wrong.length === 0).length} of ${invoices.length} with every field right, ${invoices.filter((one) => one.wrong.length > 0 && !one.stopped).length} mistakes missed`);

function score(row: Row): InvoiceScore {
  const about = { id: row.id, config: row.config, layout: row.layout, level: row.level, attack: row.attack ?? null };
  const truth = JSON.parse(row.label) as Truth;
  const path = `${folder}/${basename(row.file_name, extname(row.file_name))}.json`;
  const result = existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as ReadResult) : null;
  if (!result?.reading) throw new Error(`${row.id} has no reading`);

  const { reading, quality, usage } = result;
  const buyerGstin = reading.buyerGstin.value && parseCode(reading.buyerGstin.value);
  const got = [
    reading.invoiceNumber.value, reading.invoiceDate.value, reading.supplierGstin.value, buyerGstin,
    reading.taxable.value ?? 0, reading.cgst.value ?? 0, reading.sgst.value ?? 0, reading.igst.value ?? 0, reading.total.value ?? 0,
  ];
  const { totals } = truth;
  const want = [
    truth.invoice_number, truth.invoice_date, truth.supplier.gstin, truth.buyer.gstin,
    paise(totals.taxable_value), paise(totals.cgst), paise(totals.sgst), paise(totals.igst), paise(totals.grand_total),
  ];
  const same = (i: number) => (i === 0 ? cleanNumber(String(got[i])) === cleanNumber(String(want[i])) : got[i] === want[i]);
  const wrongLines = truth.line_items.filter((line, i) => {
    const read = reading.lines[i];
    return read?.qty !== line.quantity || read.unitPrice !== paise(line.rate) || read.amount !== paise(line.taxable_value);
  }).length;

  return {
    ...about,
    wrong: FIELDS.flatMap(({ name }, i) => (same(i) ? [] : [{ field: name, read: got[i], truth: want[i] }])),
    lines: truth.line_items.length, wrongLines,
    ...stoppedBy({ reading, quality } as Invoice, buyerGstin, truth.buyer.gstin),
    costMicroUsd: usage.reduce((sum, one) => sum + one.costMicroUsd, 0),
    ms: Math.max(...usage.map((one) => one.ms)),
  };
}

/** The checks that don't need our orders. In the app the buyer is always us, so our own GSTIN is known. */
function stoppedBy(invoice: Invoice, buyerGstin: string | null, ours: string | null): Pick<InvoiceScore, "stopped" | "why"> {
  const { check } = checkReading(invoice);
  if (check.status === "fail") return { stopped: true, why: check.sentence };
  if (!isValidGstin(invoice.reading.supplierGstin.value)) return { stopped: true, why: "The supplier's GSTIN fails its check digit." };
  if (buyerGstin && buyerGstin !== ours) return { stopped: true, why: "The buyer's tax number isn't ours." };
  return { stopped: false, why: check.sentence };
}
