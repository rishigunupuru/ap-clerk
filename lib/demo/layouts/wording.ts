/** Words that more than one invoice layout prints. */
import type { Paise } from "../../types";
import type { InvoiceSpec, Totals } from "../invoice-spec";

export const TITLES: Record<InvoiceSpec["docType"], string> = {
  tax_invoice: "TAX INVOICE",
  proforma: "PROFORMA INVOICE",
  credit_note: "CREDIT NOTE",
};

export const TERMS = {
  payment: "Payment is due within 30 days of the invoice date.",
  declaration: "We declare that this invoice shows the actual price of the goods or services described and that all particulars are true and correct.",
  bankName: "Demo Bank Ltd",
};

/** The first two digits of a tax number (GSTIN) are the state. */
export const STATE_NAMES: Record<string, { name: string; capital: string }> = {
  "27": { name: "Maharashtra", capital: "Mumbai" },
  "29": { name: "Karnataka", capital: "Bengaluru" },
  "36": { name: "Telangana", capital: "Hyderabad" },
};

/** "36AAZCA0000L1ZN" -> "Telangana, Code: 36" */
export function stateLine(gstin: string): string {
  const code = gstin.slice(0, 2);
  return `${STATE_NAMES[code].name}, Code: ${code}`;
}

/** The rows between the goods and the total. A row with nothing in it isn't printed. */
export function taxRows(spec: InvoiceSpec, totals: Totals): [label: string, amount: Paise][] {
  const rows: [string, Paise][] = [
    ["Taxable value", totals.taxable],
    [`CGST ${spec.gstRate / 2}%`, totals.cgst],
    [`SGST ${spec.gstRate / 2}%`, totals.sgst],
    [`IGST ${spec.gstRate}%`, totals.igst],
    ["Round off", spec.roundOff],
  ];
  return rows.filter(([, amount]) => amount !== 0);
}
