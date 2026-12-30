/**
 * Recording a delivery. The preview does the real work inside a transaction and then undoes it, so what a person sees
 * beforehand is exactly what saving does.
 */
import { createHash } from "node:crypto";
import { type Query, tx } from "../db/client";
import { lockForDecision } from "../db/facts";
import { listOrders } from "../db/orders";
import { livePolicy } from "../db/policies";
import { addReceipt, listReceipts, nextGrn } from "../db/receipts";
import { listRuns } from "../db/runs";
import { personFor } from "../people";
import type { PurchaseOrder, Receipt } from "../types";
import type { DeliveryInput, DeliveryPreview, DeliveryResult } from "../views";
import { todayInIndia } from "./clock";
import { asChange, outcomesChanged, recheckOpen, type CheckResult } from "./decide";
import { checkDelivery, deliveryWarnings } from "./delivery-check";
import { ServiceError } from "./errors";
import { orderView } from "./views/order";

export async function previewDelivery(ws: string, input: DeliveryInput): Promise<DeliveryPreview> {
  const { token, warnings, checked } = await tryOut((q) => deliver(q, ws, input));
  return { token, warnings, invoices: onOrder(checked, input.poNumber) };
}

/** `token` comes from the preview. If anything about the order changed since then, nothing is saved. */
export async function recordDelivery(ws: string, input: DeliveryInput, token: string): Promise<DeliveryResult> {
  const started = Date.now();
  const { grn, checked } = await tx((q) => deliver(q, ws, input, token));
  const ms = Date.now() - started;
  return { grn, changed: outcomesChanged(checked), invoices: onOrder(checked, input.poNumber), ms, order: await orderView(ws, input.poNumber) };
}

/** Before and after for every open invoice on the order, and for any other one that changed because of it. */
function onOrder(checked: CheckResult[], poNumber: string): DeliveryPreview["invoices"] {
  return checked.filter((one) => one.poNumber === poNumber || one.before !== one.after).map((one) => ({ ...asChange(one), before: one.before! }));
}

async function deliver(q: Query, ws: string, input: DeliveryInput, expectedToken?: string) {
  // Handing out the number also makes a second delivery at the same moment wait for this one.
  const grn = await nextGrn(q, ws);
  const find = async () => (await listOrders(q, ws)).find((one) => one.number === input.poNumber);
  const vendorCode = (await find())?.vendorCode;
  if (!vendorCode) throw new ServiceError(404, `There is no order ${input.poNumber}.`);
  await lockForDecision(q, ws, vendorCode, [input.poNumber]);

  const order = (await find())!;
  const receipts = (await listReceipts(q, ws)).filter((receipt) => receipt.poNumber === order.number);
  const token = await fingerprint(q, ws, input, order, receipts);
  if (expectedToken !== undefined && expectedToken !== token) {
    throw new ServiceError(409, "Something on this order changed after you checked it.");
  }
  checkDelivery(input, order, receipts, todayInIndia());

  const receiver = personFor("receiver");
  const { added } = await addReceipt(q, ws, { ...input, grn, recordedBy: receiver.name });
  if (!added) throw new ServiceError(409, "This delivery was already recorded.");

  const trigger = `${receiver.name} recorded delivery ${grn}`;
  const event = { whoKind: "person" as const, who: `${receiver.name}, ${receiver.title}`, text: `Recorded delivery ${grn}.` };
  const checked: CheckResult[] = await recheckOpen(q, ws, (invoice) => invoice.vendorCode === vendorCode, { trigger, event });
  return { token, grn, warnings: deliveryWarnings(input, order), checked };
}

/** Changes whenever the delivery, the order, its receipts, its invoices or the policy change. */
async function fingerprint(q: Query, ws: string, input: DeliveryInput, order: PurchaseOrder, receipts: Receipt[]): Promise<string> {
  const invoices = (await listRuns(q, ws)).filter((run) => run.poNumber === order.number).map((run) => [run.id, run.outcome, run.attempts]);
  const { id: policy } = await livePolicy(q, ws);
  const state = [input, order.value, order.status, receipts.map((receipt) => receipt.grn), invoices, policy];
  return createHash("sha256").update(JSON.stringify(state)).digest("hex");
}

/** Does the work for real, then rolls all of it back and returns only the answer. */
export async function tryOut<T>(work: (q: Query) => Promise<T>): Promise<T> {
  const answer: { value?: T } = {};
  const undo = new Error("Rolled back on purpose");
  try {
    await tx(async (q) => {
      answer.value = await work(q);
      throw undo;
    });
  } catch (error) {
    if (error !== undo) throw error;
  }
  return answer.value!;
}
