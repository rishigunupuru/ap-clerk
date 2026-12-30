/** The list behind the Invoices page and the search box at the top. */
import { cleanNumber } from "../../text";
import { INVOICE_TABS, type InvoiceListView, type InvoiceTab } from "../../views";
import { failStuckRuns } from "../stuck";
import { listItem, mostUrgentFirst } from "./list-item";
import { invoiceRows, needsPerson, type InvoiceRow } from "./rows";

const TABS: Record<InvoiceTab, (run: InvoiceRow) => boolean> = {
  all: (run) => !run.isHistory,
  needs_person: needsPerson,
  approved: (run) => !run.isHistory && run.outcome === "approved",
  blocked: (run) => run.outcome === "blocked",
  rejected: (run) => run.outcome === "rejected",
  history: (run) => run.isHistory,
};

export async function invoicesView(ws: string, { search, tab }: { search: string; tab: InvoiceTab }): Promise<InvoiceListView> {
  await failStuckRuns(ws);
  const found = (await invoiceRows(ws)).filter((run) => matches(run, search));
  const counts = Object.fromEntries(INVOICE_TABS.map((one) => [one, found.filter(TABS[one]).length])) as InvoiceListView["counts"];
  return { invoices: mostUrgentFirst(found.filter(TABS[tab])).map(listItem), counts };
}

/** Finds a supplier, an invoice number or an order. Spaces and dashes don't matter: "inv1987" finds "INV-1987". */
function matches({ vendorName, invoiceNumber, poNumber }: InvoiceRow, search: string): boolean {
  return [vendorName, invoiceNumber, poNumber].some((text) => cleanNumber(text).includes(cleanNumber(search)));
}
