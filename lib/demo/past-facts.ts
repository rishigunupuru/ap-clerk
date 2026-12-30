/**
 * The facts behind the sample history: what our records said on the day each invoice was approved. With them, a new
 * policy can be tested on these invoices too. The invoices are made up, like the rest of the demo company.
 */
import { selectFacts } from "../db/facts";
import type { Facts, OtherInvoice } from "../types";
import { DEFAULT_SETTINGS, PAST_INVOICES, PURCHASE_ORDERS, RECEIPTS, SERVICE_CONFIRMATIONS, VENDORS, type PastInvoice } from "./data";
import { specToQuality, specToReading } from "./invoice-spec";
import { invoiceFor } from "./specs";

/** The sample history as later invoices see it. */
export const PAST_AS_OTHERS: OtherInvoice[] = PAST_INVOICES.map((past, i) => ({
  runId: past.key, seq: i + 1, sha256: "", outcome: "approved", vendorCode: past.vendorCode, invoiceNumber: past.number,
  invoiceDate: past.date, poNumber: past.poNumber, taxable: past.taxable, total: past.total, acceptedPriceRise: 0,
  billed: past.billed, serviceMonth: past.serviceMonth, challanNumbers: [],
}));

export function pastFacts(past: PastInvoice): Facts {
  const index = PAST_INVOICES.indexOf(past);
  const qty = past.billed[0]?.qty ?? 1;
  const spec = invoiceFor(past.poNumber, { number: past.number, date: past.date, qty, price: past.taxable / qty / 100 });
  const invoice = {
    // There is no file, so the key stands in for its fingerprint.
    runId: past.key, seq: index + 1, sha256: past.key, reading: specToReading(spec), quality: specToQuality(spec),
    decisions: [], today: past.approvedOn, settings: DEFAULT_SETTINGS,
  };
  return selectFacts(invoice, {
    vendors: VENDORS,
    // An order is closed only after its last invoice, so on that day they were all open.
    orders: PURCHASE_ORDERS.map((order) => ({ ...order, status: "open" })),
    receipts: RECEIPTS.filter((receipt) => receipt.receivedOn <= past.approvedOn),
    serviceConfirmations: SERVICE_CONFIRMATIONS.filter((one) => one.month <= past.approvedOn.slice(0, 7)),
    invoices: PAST_AS_OTHERS.slice(0, index),
  });
}
