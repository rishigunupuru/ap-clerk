/** Every purchase order with how much of it was ordered, received and billed, and the invoices that still wait. */
import { query } from "../../db/client";
import { listOrders } from "../../db/orders";
import { listReceipts, listServiceConfirmations } from "../../db/receipts";
import { listInvoices, listRuns } from "../../db/runs";
import { listVendors } from "../../db/vendors";
import { plural, thing } from "../../rules/words";
import type { OrderListItem } from "../../views";
import { approvedOn, billedBy, countReceived, usedOn } from "./figures";
import { ordersToConfirm } from "./list-item";

export async function ordersView(ws: string): Promise<OrderListItem[]> {
  const [orders, vendors, receipts, confirmations, invoices, runs] = await Promise.all([
    listOrders(query, ws), listVendors(query, ws), listReceipts(query, ws), listServiceConfirmations(query, ws), listInvoices(query, ws), listRuns(query, ws),
  ]);
  const sum = <T>(items: T[], pick: (item: T) => number) => items.reduce((total, item) => total + pick(item), 0);

  return orders.map((order) => {
    const { number, title, kind, status, createdOn, value, lines } = order;
    const base = {
      number, title, kind, status, createdOn, value,
      vendorName: vendors.find((vendor) => vendor.code === order.vendorCode)!.name,
      openInvoices: runs.filter((run) => run.outcome === "held" || run.outcome === "needs_review")
        .filter((run) => run.poNumber === number || ordersToConfirm(run.question).includes(number))
        .map((run) => ({ runId: run.id, invoiceNumber: run.invoiceNumber, total: run.total, outcome: run.outcome!, isConfirmed: run.poNumber === number })),
    };
    if (kind === "service") {
      const received = sum(confirmations.filter((one) => one.poNumber === number), (one) => one.amount);
      return { ...base, unit: null, ordered: value, received, billed: usedOn(order, invoices) };
    }
    const arrived = receipts.filter((receipt) => receipt.poNumber === number);
    const approved = approvedOn(order, invoices);
    return {
      ...base,
      unit: lines.length === 1 ? plural(thing(lines[0]), 2) : plural(lines[0].unit, 2),
      ordered: sum(lines, (line) => line.qty),
      received: sum(lines, (line) => countReceived(arrived, line).accepted),
      billed: sum(lines, (line) => billedBy(approved, line.lineNo)),
    };
  });
}
