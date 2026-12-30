/**
 * Scores real Claude readings of invoices made by someone else against their published true values.
 * The invoices: https://huggingface.co/datasets/Divya52/indian-gst-invoices (CC BY 4.0, synthetic).
 * Usage: npx tsx scripts/score-reading.ts chosen.json folder-of-readings [file-to-save.json]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname } from "node:path";
import { checkReading } from "../lib/rules/r2-reading";
import type { Invoice } from "../lib/rules/invoice";
import { cleanNumber, isValidGstin } from "../lib/text";
import type { ReadResult } from "../lib/types";

interface Truth {
  invoice_number: string;
  invoice_date: string;
  supplier: { gstin: string };
  buyer: { gstin: string };
  line_items: { quantity: number; rate: number; taxable_value: number }[];
  totals: { taxable_value: number; cgst: number | null; sgst: number | null; igst: number | null; grand_total: number };
}

interface Row {
  config: string;
  id: string;
  file_name: string;
  level: string;
  layout: string;
  attack?: string;
  label: string;
}

const [chosenPath, folder, savePath] = process.argv.slice(2);
const rows = JSON.parse(readFileSync(chosenPath, "utf8")) as Row[];
const paise = (amount: number | null) => Math.round((amount ?? 0) * 100);

const results = rows.map(score);
for (const config of ["synthetic", "injection"]) report(config);

const cost = results.reduce((sum, r) => sum + r.costMicroUsd, 0) / 1_000_000;
const times = results.map((r) => r.ms).sort((a, b) => a - b);
console.log(`\ncost ${cost.toFixed(4)} dollars, middle time ${times[Math.floor(times.length / 2)]} ms`);
if (savePath) writeFileSync(savePath, JSON.stringify(results, null, 1));

function score(row: Row) {
  const about = { id: row.id, config: row.config, layout: row.layout, level: row.level, attack: row.attack ?? null };
  const path = `${folder}/${basename(row.file_name, extname(row.file_name))}.json`;
  const result = existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as ReadResult) : null;
  if (!result?.reading) return { ...about, wrong: ["not read"], lines: 0, wrongLines: 0, stopped: true, why: "not read", costMicroUsd: 0, ms: 0 };

  const { reading, quality, usage } = result;
  const truth = JSON.parse(row.label) as Truth;
  const pairs: [name: string, got: unknown, want: unknown][] = [
    ["invoice number", cleanNumber(reading.invoiceNumber.value), cleanNumber(truth.invoice_number)],
    ["date", reading.invoiceDate.value, truth.invoice_date],
    ["supplier GSTIN", reading.supplierGstin.value, truth.supplier.gstin],
    ["buyer GSTIN", reading.buyerGstin.value, truth.buyer.gstin],
    ["taxable", reading.taxable.value ?? 0, paise(truth.totals.taxable_value)],
    ["CGST", reading.cgst.value ?? 0, paise(truth.totals.cgst)],
    ["SGST", reading.sgst.value ?? 0, paise(truth.totals.sgst)],
    ["IGST", reading.igst.value ?? 0, paise(truth.totals.igst)],
    ["total", reading.total.value ?? 0, paise(truth.totals.grand_total)],
  ];
  const wrong = pairs.filter(([, got, want]) => got !== want).map(([name, got, want]) => `${name}: read ${got}, true ${want}`);
  const wrongLines = truth.line_items.filter((line, i) => {
    const read = reading.lines[i];
    return read?.qty !== line.quantity || read.unitPrice !== paise(line.rate) || read.amount !== paise(line.taxable_value);
  }).length;

  const { check } = checkReading({ reading, quality } as Invoice);
  const badGstin = !isValidGstin(reading.supplierGstin.value);
  return {
    ...about, wrong, lines: truth.line_items.length, wrongLines,
    stopped: check.status === "fail" || badGstin,
    why: badGstin ? "supplier GSTIN fails its check digit" : check.sentence,
    costMicroUsd: usage.reduce((sum, u) => sum + u.costMicroUsd, 0),
    ms: Math.max(...usage.map((u) => u.ms)),
  };
}

function report(config: string) {
  const set = results.filter((r) => r.config === config);
  const count = (test: (r: (typeof set)[number]) => boolean) => set.filter(test).length;
  const total = (pick: (r: (typeof set)[number]) => number) => set.reduce((sum, r) => sum + pick(r), 0);
  console.log(`\n${config}: all 9 key fields right on ${count((r) => r.wrong.length === 0)} of ${set.length} invoices`);
  console.log(`  fields right: ${set.length * 9 - total((r) => r.wrong.length)} of ${set.length * 9}; lines right: ${total((r) => r.lines - r.wrongLines)} of ${total((r) => r.lines)}`);
  console.log(`  wrong and stopped by our checks: ${count((r) => r.wrong.length > 0 && r.stopped)}`);
  console.log(`  wrong and NOT stopped: ${count((r) => r.wrong.length > 0 && !r.stopped)}`);
  console.log(`  right but stopped anyway: ${count((r) => r.wrong.length === 0 && r.stopped)}`);
  for (const r of set.filter((x) => x.wrong.length > 0 || x.stopped)) {
    console.log(`  ${r.stopped ? "stopped" : "MISSED "} ${r.id} ${r.layout}/${r.level} ${r.attack ?? ""} | ${r.wrong.join("; ") || "fields right"} | wrong lines ${r.wrongLines} | ${r.why}`);
  }
}
