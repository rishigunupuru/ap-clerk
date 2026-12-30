/** One purchase order: what was ordered, what arrived, and every invoice on it. */
import { query } from "../../db/client";
import { listOrders } from "../../db/orders";
import { listReceipts } from "../../db/receipts";
import { listInvoices, type ListedRun } from "../../db/runs";
import { listVendors } from "../../db/vendors";
import { EXAMPLES } from "../../demo/examples";
import { personFor } from "../../people";
import type { OrderView } from "../../views";
import { ServiceError } from "../errors";
import { failStuckRuns } from "../stuck";
import { approvedOn, billedBy, countReceived, usedOn } from "./figures";
import { listItem, ordersToConfirm } from "./list-item";
import { invoiceRows, needsPerson } from "./rows";

export async function orderView(ws: string, poNumber: string): Promise<OrderView> {
  await failStuckRuns(ws);
  const order = (await listOrders(query, ws)).find((one) => one.number === poNumber);
  if (!order) throw new ServiceError(404, `There is no order ${poNumber}.`);

  const [vendors, allReceipts, invoices, runs] = await Promise.all([
    listVendors(query, ws), listReceipts(query, ws), listInvoices(query, ws), invoiceRows(ws),
  ]);
  const receipts = allReceipts.filter((receipt) => receipt.poNumber === poNumber);
  const approved = approvedOn(order, invoices);
  return {
    number: order.number, title: order.title, kind: order.kind, value: order.value, status: order.status, createdOn: order.createdOn,
    vendorName: vendors.find((vendor) => vendor.code === order.vendorCode)!.name,
    lines: order.lines.map((line) => ({ ...line, ...countReceived(receipts, line), billedApproved: billedBy(approved, line.lineNo) })),
    receipts,
    approvedValue: usedOn(order, invoices),
    invoices: runs.filter((run) => run.poNumber === poNumber || isExpectedOn(run, poNumber)).map((run) => ({ ...listItem(run), billed: run.billed })),
    toConfirm: runs.filter((run) => needsPerson(run) && ordersToConfirm(run.question).includes(poNumber)).map(listItem),
    receiver: personFor("receiver"),
  };
}

/** An example's invoice whose order number hasn't been read yet, or couldn't be. */
function isExpectedOn(run: ListedRun, poNumber: string): boolean {
  if (run.poNumber !== null || run.state === "finished") return false;
  return EXAMPLES.some((example) => example.key === run.exampleKey && example.poNumbers.includes(poNumber));
}
