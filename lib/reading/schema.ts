/**
 * What Claude must return for an invoice. Every value is the text as printed, never a converted number,
 * so our own code does the converting and can be tested. A field that isn't printed is null.
 */
import { z } from "zod";

const printedValue = z.object({
  text: z.string().describe("The value alone, exactly as printed, without its label"),
  quote: z.string().describe("The words it was read from, copied exactly. Usually the label and the value"),
  page: z.number().describe("Page number, starting at 1"),
});
const printed = printedValue.nullable();
const plain = z.string().nullable();

const line = z.object({
  description: plain,
  itemCode: plain.describe("The supplier's or buyer's item code, not the HSN code"),
  hsn: plain.describe("HSN or SAC code"),
  qty: plain,
  unit: plain.describe("For example Nos, Boxes, Pcs, Lot, Month"),
  unitPrice: plain.describe("Price of one unit. If prices with and without tax are both printed, the one without tax"),
  amount: plain.describe("Line amount. If amounts with and without tax are both printed, the one without tax"),
  gstRate: plain.describe("GST percent printed on this line, for example 18% or 9% + 9%"),
  quote: plain.describe("The whole row as printed"),
  page: z.number().nullable(),
});

export const invoiceSchema = z.object({
  docType: z.enum(["tax_invoice", "credit_note", "proforma", "delivery_challan", "other"]).nullable(),
  invoiceNumber: printed.describe("The supplier's invoice number"),
  invoiceDate: printed,
  currency: printed.describe("The currency symbol or word next to the amounts, for example ₹, Rs, INR or $. If there is none, the currency word in the amount in words"),
  supplierName: printed.describe("The company that issued the document"),
  supplierGstin: printed.describe("The supplier's GSTIN, 15 characters"),
  buyerName: printed.describe("The company being billed"),
  buyerGstin: printed,
  poNumber: printed.describe("The buyer's purchase order number. Its quote must include the label, such as P.O. No"),
  challanNumbers: z.array(printedValue).describe("Every delivery challan or delivery note number. Empty when none is printed"),
  servicePeriod: printed.describe("The month or dates the service was done in, for a service invoice"),
  bankAccount: printed.describe("The account number to pay the supplier into"),
  ifsc: printed.describe("The IFSC code of that account"),
  pricesIncludeTax: z.boolean().nullable().describe("True only when the unit prices you copied already include GST"),
  gstRate: printed.describe("Total GST percent printed for the whole invoice, for example IGST 18% or CGST 9% + SGST 9%"),
  lines: z.array(line).describe("Every item row and every extra charge added before tax, such as freight or packing"),
  taxable: printed.describe("Total before tax"),
  cgst: printed.describe("CGST amount in money, not the percent"),
  sgst: printed.describe("SGST or UTGST amount in money, not the percent"),
  igst: printed.describe("IGST amount in money, not the percent"),
  roundOff: printed.describe("Round-off amount with its sign"),
  total: printed.describe("Final invoice total including tax"),
});

export type InvoiceAnswer = z.infer<typeof invoiceSchema>;
export type PrintedValue = z.infer<typeof printedValue>;
export type LineAnswer = InvoiceAnswer["lines"][number];
