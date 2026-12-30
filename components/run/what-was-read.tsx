/** What Claude read, the exact words it came from, and how code verified each value. */
import { Icon } from "@/components/icons";
import { More, Panel } from "@/components/panel";
import { Table, Td, Th } from "@/components/table";
import { formatCost, formatDate, formatSeconds } from "@/lib/client/format";
import { formatRupees } from "@/lib/money";
import type { DocType, Field, Reading, ReadingQuality } from "@/lib/types";
import type { RunDetail } from "@/lib/views";

const DOC_TYPES: Record<DocType, string> = {
  tax_invoice: "Tax invoice",
  credit_note: "Credit note",
  proforma: "Proforma invoice",
  delivery_challan: "Delivery challan",
  other: "Not an invoice",
};

/** The fields that code verifies (see lib/reading/quality.ts). The others get no tick. */
const VERIFIED_IN_SCANS = ["invoiceNumber", "invoiceDate", "supplierGstin", "poNumber", "bankAccount", "taxable", "total"];
const VERIFIED_IN_PDFS = [...VERIFIED_IN_SCANS, "cgst", "sgst", "igst"];

interface Row { key: string; label: string; value: string | null; source: string | null; page: number | null }

function row<T>(key: string, label: string, field: Field<T>, write: (value: T) => string = String): Row {
  return { key, label, value: field.value === null ? null : write(field.value), source: field.source, page: field.page };
}

interface WhatWasReadProps {
  reading: Reading;
  quality: ReadingQuality;
  ai: RunDetail["ai"];
}

export function WhatWasRead({ reading, quality, ai }: WhatWasReadProps) {
  const main = [
    row("supplierName", "Supplier", reading.supplierName),
    row("invoiceNumber", "Invoice number", reading.invoiceNumber),
    row("invoiceDate", "Invoice date", reading.invoiceDate, formatDate),
    row("poNumber", "Order number", reading.poNumber),
    row("bankAccount", "Bank account", reading.bankAccount),
    row("taxable", "Before tax", reading.taxable, formatRupees),
    row("total", "Total", reading.total, formatRupees),
  ];
  const others = [
    row("supplierGstin", "Supplier GSTIN", reading.supplierGstin),
    row("buyerName", "Billed to", reading.buyerName),
    row("buyerGstin", "Our GSTIN", reading.buyerGstin),
    ...reading.challanNumbers.map((challan, i) => row(`challanNumbers.${i}`, "Delivery challan", challan)),
    row("serviceMonth", "Month of service", reading.serviceMonth),
    row("ifsc", "IFSC", reading.ifsc),
    row("cgst", "CGST", reading.cgst, formatRupees),
    row("sgst", "SGST", reading.sgst, formatRupees),
    row("igst", "IGST", reading.igst, formatRupees),
    row("roundOff", "Round-off", reading.roundOff, formatRupees),
  ].filter((field) => field.value !== null);

  return (
    <Panel title="What was read" aside={`${DOC_TYPES[reading.docType]}, ${quality.isScan ? "scan or photo" : "digital PDF"}`}>
      <Warnings quality={quality} />
      <div className="mb-3 space-y-1 text-sm text-ink-soft">
        {ai && <p>{howItWasRead(ai)}</p>}
        <p className="flex gap-1.5">
          <Icon name="check-circle" size={14} className="mt-1 text-approved" />
          {quality.isScan ? "means two separate readings of the scan agree." : "means code found these exact words in the PDF's own text."}
        </p>
      </div>
      <Rows rows={main} quality={quality} />
      <Lines reading={reading} />
      {others.length > 0 && <More summary={`${others.length} more fields`}><Rows rows={others} quality={quality} /></More>}
    </Panel>
  );
}

function howItWasRead(ai: NonNullable<RunDetail["ai"]>): string {
  const times = ai.readings === 2 ? "twice" : "once";
  if (ai.source === "saved") return `This is a saved reading. Claude (${ai.model}) read this same file ${times} earlier, and nothing was read live this time.`;
  return `Claude (${ai.model}) read the invoice ${times} in ${formatSeconds(ai.ms)}, for ${formatCost(ai.costMicroUsd)}.`;
}

function Rows({ rows, quality }: { rows: Row[]; quality: ReadingQuality }) {
  return (
    <dl className="border-t border-rule text-sm">
      {rows.map((field) => {
        const doubt = doubtAbout(field, quality);
        return (
          <div key={field.key} className="grid gap-x-4 border-b border-rule py-2.5 sm:grid-cols-[8rem_1fr_1fr]">
            <dt className="text-ink-soft">{field.label}</dt>
            <dd>
              <p className="font-medium break-words tabular-nums">{field.value ?? "Not printed"}</p>
              {doubt && <p className="flex gap-1 text-xs"><Icon name="note" size={14} className="mt-0.5 text-held" />{doubt}</p>}
            </dd>
            <dd className="flex gap-1.5 text-xs leading-5 text-ink-soft">
              {field.source && (
                <>
                  {!doubt && isVerified(field, quality) && <><Icon name="check-circle" size={14} className="mt-0.75 text-approved" /><span className="sr-only">Verified:</span></>}
                  <span className="min-w-0"><q className="font-mono break-words text-ink">{field.source}</q>{field.page && ` page ${field.page}`}</span>
                </>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** What a person should look at again, or null. */
function doubtAbout(field: Row, quality: ReadingQuality): string | null {
  const differing = quality.disagreements.find((item) => item.field === field.key);
  if (differing) return `Two readings differ: ${differing.first ?? "nothing"} and ${differing.second ?? "nothing"}`;
  return quality.quotesNotFound.includes(field.key) ? "These words aren't in the PDF's text" : null;
}

/** Digital PDFs are checked against their own text. Scans have none, so two readings are compared instead. */
function isVerified(field: Row, quality: ReadingQuality): boolean {
  return quality.isScan ? quality.readings === 2 && VERIFIED_IN_SCANS.includes(field.key) : VERIFIED_IN_PDFS.includes(field.key);
}

function Lines({ reading }: { reading: Reading }) {
  if (reading.lines.length === 0) return null;
  return (
    <div className="mt-5">
      <Table label="Invoice lines">
        <thead>
          <tr><Th>Line on the invoice</Th><Th number>Quantity</Th><Th number>Price</Th><Th number>Amount</Th></tr>
        </thead>
        <tbody>
          {reading.lines.map((line) => (
            <tr key={line.lineNo}>
              <Td>{line.description}</Td>
              <Td number>{line.qty === null ? "" : `${line.qty.toLocaleString("en-IN")} ${line.unit ?? ""}`}</Td>
              <Td number>{line.unitPrice === null ? "" : formatRupees(line.unitPrice)}</Td>
              <Td number>{line.amount === null ? "" : formatRupees(line.amount)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

/** Things code found in the PDF that a reader should know about. */
function Warnings({ quality }: { quality: ReadingQuality }) {
  const warnings = [
    ...quality.instructionText.map((text) => `The PDF contains text that tries to give orders. It has no effect, because Claude only fills in fields and fixed rules decide. The text: "${text}"`),
    ...quality.otherAccountNumbers.map((number) => `Another account number is printed on the page: ${number}.`),
  ];
  return warnings.map((text) => (
    <p key={text} className="mb-3 flex gap-2 rounded bg-held-wash px-3 py-2 text-sm"><Icon name="note" className="mt-0.5 text-held" />{text}</p>
  ));
}
