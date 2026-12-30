/** The three sums every order screen needs: what arrived, which invoices are approved, and what they billed. */
import { normalizeUnit } from "../../text";
import type { OtherInvoice, PoLine, PurchaseOrder, Receipt } from "../../types";

/** Only goods counted in the order's own unit. */
export function countReceived(receipts: Receipt[], line: PoLine): { accepted: number; rejected: number } {
  const counted = receipts.flatMap((receipt) => receipt.lines)
    .filter((one) => one.lineNo === line.lineNo && normalizeUnit(one.unit) === normalizeUnit(line.unit));
  return {
    accepted: counted.reduce((sum, one) => sum + one.acceptedQty, 0),
    rejected: counted.reduce((sum, one) => sum + one.rejectedQty, 0),
  };
}

export function approvedOn(order: PurchaseOrder, invoices: OtherInvoice[]): OtherInvoice[] {
  return invoices.filter((one) => one.outcome === "approved" && one.vendorCode === order.vendorCode && one.poNumber === order.number);
}

export function billedBy(invoices: OtherInvoice[], lineNo: number): number {
  return invoices.flatMap((one) => one.billed).filter((one) => one.lineNo === lineNo).reduce((sum, one) => sum + one.qty, 0);
}
