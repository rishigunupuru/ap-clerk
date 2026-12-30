/** One purchase order: what was ordered, what arrived, and every invoice on it. */
import { query } from "../../db/client";
import { listOrders } from "../../db/orders";
import { listReceipts } from "../../db/receipts";
import { listInvoices, listRuns } from "../../db/runs";
import { listVendors } from "../../db/vendors";
import { EXAMPLES } from "../../demo/examples";
import { personFor } from "../../people";
import type { OrderView, RunListItem } from "../../views";
import { ServiceError } from "../errors";
import { failStuckRuns } from "../stuck";
import { approvedOn, billedBy, countReceived } from "./figures";

export async function orderView(ws: string, poNumber: string): Promise<OrderView> {
  await failStuckRuns(ws);
  const order = (await listOrders(query, ws)).find((one) => one.number === poNumber);
  if (!order) throw new ServiceError(404, `There is no order ${poNumber}.`);

  const [vendors, allReceipts, invoices, runs] = await Promise.all([
    listVendors(query, ws), listReceipts(query, ws), listInvoices(query, ws), listRuns(query, ws),
  ]);
  const receipts = allReceipts.filter((receipt) => receipt.poNumber === poNumber);
  const approved = approvedOn(order, invoices);
  return {
    number: order.number, title: order.title, kind: order.kind, value: order.value, status: order.status,
    vendorName: vendors.find((vendor) => vendor.code === order.vendorCode)!.name,
    lines: order.lines.map((line) => ({ ...line, ...countReceived(receipts, line), billedApproved: billedBy(approved, line.lineNo) })),
    receipts,
    // Accepted price rises don't use up the order, the same as in rule R10.
    approvedValue: approved.reduce((sum, one) => sum + one.taxable - one.acceptedPriceRise, 0),
    invoices: runs.filter((run) => run.poNumber === poNumber || isExpectedOn(run, poNumber)),
    receiver: personFor("receiver"),
  };
}

/** An example's invoice whose order number hasn't been read yet, or couldn't be. */
function isExpectedOn(run: RunListItem, poNumber: string): boolean {
  if (run.poNumber !== null || run.state === "finished") return false;
  return EXAMPLES.some((example) => example.key === run.exampleKey && example.poNumbers.includes(poNumber));
}
