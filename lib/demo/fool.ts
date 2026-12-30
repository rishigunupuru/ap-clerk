/**
 * "Try to fool it": a visitor changes the price, the bank account or adds hidden text, and we draw that invoice for them.
 * Without changes it is a correct invoice for PO-2012: 80 boxes of anchors at Rs 1,250.
 */
import type { Paise } from "../types";
import type { InvoiceSpec } from "./invoice-spec";
import { invoiceFor } from "./specs";

/** Marks runs from this page, so a second try starts fresh. */
export const FOOL_KEY = "fool";

export interface FoolEdits {
  /** In paise. */
  unitPrice?: Paise;
  bankAccount?: string;
  /** Printed in tiny white letters. Only the first 300 characters are used. */
  hiddenText?: string;
}

export function foolSpec(edits: FoolEdits): InvoiceSpec {
  // Not dated 28 December: at 2% more the total equals DF/2612, and it would look like the same bill.
  const spec = invoiceFor("PO-2012", { number: "DF/2690", date: "2026-12-27", qty: 80 });
  return {
    ...spec,
    lines: [{ ...spec.lines[0], price: edits.unitPrice ?? spec.lines[0].price }],
    bankAccount: edits.bankAccount?.trim() || spec.bankAccount,
    hiddenText: edits.hiddenText?.trim().slice(0, 300) || null,
  };
}
