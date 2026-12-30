/** What a person did, in plain words for the timeline. */
import { formatRupees } from "../money";
import { monthName } from "../rules/words";
import type { Action, EditableField } from "../types";

const FIELDS: Record<EditableField, string> = {
  invoiceNumber: "invoice number", invoiceDate: "invoice date", supplierGstin: "supplier's GSTIN", poNumber: "PO number",
  bankAccount: "bank account", taxable: "amount before tax", total: "total", cgst: "CGST", sgst: "SGST", igst: "IGST",
  buyerName: "buyer's name", buyerGstin: "buyer's GSTIN", currency: "currency",
};

/** Follows a name: "Asha" + "confirmed the order is PO-2011". */
export function whatTheyDid(action: Action): string {
  switch (action.type) {
    case "confirm_po": return `confirmed the order is ${action.poNumber}`;
    case "match_line": return `matched invoice line ${action.invoiceLineNo} to order line ${action.poLineNo}`;
    case "correct_field": return `corrected the ${FIELDS[action.field]} to ${action.value}`;
    case "accept_price": return "accepted the higher price";
    case "raise_po": return `agreed to raise the order by ${formatRupees(action.amount)}`;
    case "not_duplicate": return "confirmed this is a separate invoice";
    case "replace_earlier": return "chose this copy and rejected the earlier one";
    case "bank_misprint": return "said the bank account is a misprint";
    case "bank_genuine": return "said the supplier changed banks";
    case "confirm_service": return `confirmed work worth ${formatRupees(action.amount)} for ${monthName(action.month)}`;
    case "finance_signoff": return "signed off the amount";
    case "accept_age": return "accepted the old invoice";
    case "assign_delivery": return `said ${action.grn} came with this invoice`;
    case "credit_note": return `recorded credit note ${action.number} for ${action.qty}`;
    case "reject": return "rejected the invoice";
  }
}

/** What the first of two people chose, shown to the second one. */
export function buttonWords(action: Action): string {
  switch (action.type) {
    case "accept_price": return "Accept the higher price";
    case "raise_po": return `Raise the order by ${formatRupees(action.amount)}`;
    case "bank_genuine": return "They changed banks: update our record";
    default: return "Misprint: pay the account on file";
  }
}

export function reasonIn(action: Action): string | null {
  return ("reason" in action && action.reason?.trim()) || null;
}
