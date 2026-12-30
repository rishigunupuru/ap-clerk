/** Gathers everything the rules may look at for one invoice. The rules themselves never touch the database. */
import { COMPANY } from "../demo/data";
import { applyCorrections } from "../rules/decisions";
import { findVendor } from "../rules/invoice";
import type { Facts, OtherInvoice, PolicySettings, PurchaseOrder, Receipt, ServiceConfirmation, Vendor } from "../types";
import type { Query } from "./client";
import { listHumanDecisions } from "./decisions";
import { listOrders } from "./orders";
import { livePolicy } from "./policies";
import { listReceipts, listServiceConfirmations } from "./receipts";
import { getRun, listInvoices } from "./runs";
import { listVendors } from "./vendors";

/**
 * Makes other decisions about this supplier wait until our transaction ends. Call it before loadFacts().
 * The order never changes: workspace, supplier, orders by number. That way two transactions can't end up
 * waiting for each other. The workspace line only makes resetWorkspace() wait; other decisions pass it.
 */
export async function lockForDecision(q: Query, ws: string, vendorCode: string | null, poNumbers: string[]): Promise<void> {
  await q("select 1 from workspaces where id = $1 for key share", [ws]);
  await q("select 1 from vendors where workspace_id = $1 and code = $2 for no key update", [ws, vendorCode]);
  await q(
    "select 1 from purchase_orders where workspace_id = $1 and number = any($2) order by number for no key update",
    [ws, poNumbers],
  );
}

/**
 * Needs a saved reading. When the supplier isn't one of ours, there are no orders or receipts in the facts.
 * Without `settings`, the live policy is used.
 */
export async function loadFacts(
  q: Query, ws: string, runId: string, options: { today: string; settings?: PolicySettings },
): Promise<Facts> {
  const run = await getRun(q, ws, runId);
  if (!run?.reading || !run.quality || !run.file) throw new Error("This invoice has not been read yet");
  const invoice = {
    runId, seq: run.seq, sha256: run.file.sha256, reading: run.reading, quality: run.quality,
    decisions: await listHumanDecisions(q, ws, runId),
    today: options.today,
    settings: options.settings ?? (await livePolicy(q, ws)).settings,
  };
  // A workspace is one small company, so each list is loaded whole and narrowed down afterwards.
  return selectFacts(invoice, {
    vendors: await listVendors(q, ws),
    orders: await listOrders(q, ws),
    receipts: await listReceipts(q, ws),
    serviceConfirmations: await listServiceConfirmations(q, ws),
    invoices: await listInvoices(q, ws),
  });
}

export interface CompanyRecords {
  vendors: Vendor[];
  orders: PurchaseOrder[];
  receipts: Receipt[];
  serviceConfirmations: ServiceConfirmation[];
  invoices: OtherInvoice[];
}

/** Keeps only the records about this invoice's supplier. */
export function selectFacts(
  invoice: Pick<Facts, "runId" | "seq" | "sha256" | "today" | "settings" | "reading" | "quality" | "decisions">, records: CompanyRecords,
): Facts {
  // Found the same way the rules find it, so the facts are always about the supplier the rules will check.
  const { reading } = applyCorrections(invoice.reading, invoice.quality, invoice.decisions, invoice.today);
  const vendor = findVendor(reading, records.vendors);
  const purchaseOrders = records.orders.filter((order) => order.vendorCode === vendor?.code);
  const isOurs = ({ poNumber }: { poNumber: string }) => purchaseOrders.some((order) => order.number === poNumber);
  return {
    ...invoice,
    company: COMPANY,
    vendors: records.vendors,
    purchaseOrders,
    receipts: records.receipts.filter(isOurs),
    serviceConfirmations: records.serviceConfirmations.filter(isOurs),
    others: records.invoices.filter((other) =>
      other.runId !== invoice.runId && ((vendor && other.vendorCode === vendor.code) || other.sha256 === invoice.sha256)),
  };
}
