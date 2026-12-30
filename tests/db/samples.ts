/** Hand-made invoices and decisions for the database tests. The real rules engine is not used here. */
import { randomUUID } from "node:crypto";
import { query } from "../../lib/db/client";
import { addDocument } from "../../lib/db/documents";
import { createRun, saveReading } from "../../lib/db/runs";
import { createWorkspace } from "../../lib/db/workspace";
import { VENDORS } from "../../lib/demo/data";
import type { Decision, Facts, Field, Outcome, ReadResult } from "../../lib/types";

export const TODAY = "2026-12-30";

function field<T>(value: T | null): Field<T> {
  return { value, source: value === null ? null : String(value), page: value === null ? null : 1 };
}

export interface SampleInvoice {
  number: string;
  /** A code that isn't in our list gives an unknown supplier. */
  vendorCode: string;
  poNumber: string;
  qty: number;
  taxable: number;
  total: number;
  date?: string;
  challan?: string;
  sha256?: string;
  exampleKey?: string;
}

/** The clean invoice from the demo: 120 boxes, the whole of PO-2001. */
export const BOLTS: SampleInvoice = {
  number: "DF/2612", vendorCode: "DEC", poNumber: "PO-2001", qty: 120, taxable: 10_200_000, total: 12_036_000,
};

export function sampleReading(invoice: SampleInvoice): ReadResult {
  const vendor = VENDORS.find((v) => v.code === invoice.vendorCode);
  return {
    source: "live",
    usage: [{ model: "test-model", purpose: "read", inputTokens: 1000, outputTokens: 500, costMicroUsd: 21_000, ms: 4200 }],
    quality: {
      isScan: false, pages: 1, readings: 1,
      quotesNotFound: [], disagreements: [], otherAccountNumbers: [], instructionText: [],
    },
    reading: {
      docType: "tax_invoice",
      invoiceNumber: field(invoice.number), invoiceDate: field(invoice.date ?? "2026-12-26"), currency: field("INR"),
      supplierName: field(vendor?.name ?? "Somebody Else Traders"), supplierGstin: field(vendor?.gstin ?? null),
      buyerName: field("Aurora Labs Private Limited"), buyerGstin: field("36AAZCA0000L1ZN"),
      poNumber: field(invoice.poNumber), challanNumbers: invoice.challan ? [field(invoice.challan)] : [],
      serviceMonth: field<string>(null), bankAccount: field("50200011100011"), ifsc: field("DEMO0000111"),
      pricesIncludeTax: false,
      lines: [{
        lineNo: 1, description: "Sample line", itemCode: null, hsn: null, unit: "box", qty: invoice.qty,
        unitPrice: Math.round(invoice.taxable / invoice.qty), amount: invoice.taxable, gstRate: 18, source: null, page: 1,
      }],
      taxable: field(invoice.taxable), cgst: field<number>(null), sgst: field<number>(null), igst: field<number>(null),
      roundOff: field<number>(null), total: field(invoice.total),
    },
  };
}

export async function newWorkspace(): Promise<string> {
  const ws = randomUUID();
  await createWorkspace(ws, "test", "testing");
  return ws;
}

/** An invoice that has arrived and been read, but not decided. */
export async function arrive(ws: string, invoice: SampleInvoice): Promise<string> {
  const documentId = await addDocument(query, ws, {
    fileName: "invoice.pdf", mime: "application/pdf", sha256: invoice.sha256 ?? randomUUID(), pages: 1,
    content: { samplePath: "/samples/invoice.pdf" },
  });
  const runId = await createRun(query, ws, { documentId, exampleKey: invoice.exampleKey ?? null });
  await saveReading(query, ws, runId, sampleReading(invoice));
  return runId;
}

export function madeByHand(facts: Facts, outcome: Outcome): Decision {
  const { reading } = facts;
  return {
    outcome, headline: outcome === "approved" ? null : "R10", failed: outcome === "approved" ? [] : ["R10"],
    sentence: `Decided by hand: ${outcome}.`, checks: [], question: null, lineMatches: [],
    vendorCode: facts.purchaseOrders[0].vendorCode, poNumber: reading.poNumber.value,
    ledger: {
      taxable: reading.taxable.value ?? 0, total: reading.total.value ?? 0, acceptedPriceRise: 0,
      billed: [{ lineNo: 1, qty: reading.lines[0].qty ?? 0 }], serviceMonth: null,
    },
  };
}
