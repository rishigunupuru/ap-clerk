/** Refuses a delivery that can't be right, and says why in plain words. */
import { cleanNumber, normalizeUnit } from "../text";
import type { PurchaseOrder, Receipt } from "../types";
import type { DeliveryInput } from "../views";
import { isDate } from "../rules/invoice";
import { countOf, dateText, number, plural, thing } from "../rules/words";
import { ServiceError } from "./errors";

/** `receipts` are the deliveries already recorded for this order. */
export function checkDelivery(input: DeliveryInput, order: PurchaseOrder, receipts: Receipt[], today: string): void {
  const refuse = (message: string) => { throw new ServiceError(400, message); };

  if (order.kind === "service") refuse(`${order.number} is for a service, so there are no goods to receive.`);
  if (order.status === "closed") refuse(`${order.number} is closed, so nothing more can be received on it.`);
  if (!isDate(input.receivedOn)) refuse("Choose the day it arrived.");
  if (input.receivedOn < order.createdOn) refuse(`${order.number} was only created on ${dateText(order.createdOn)}. Choose the day it arrived.`);
  if (input.receivedOn > today) refuse(`${dateText(input.receivedOn)} hasn't happened yet. Choose the day it arrived.`);

  const challan = cleanNumber(input.challanNo);
  const same = receipts.find((receipt) => challan !== "" && cleanNumber(receipt.challanNo) === challan);
  if (same) refuse(`Challan ${same.challanNo} was already recorded on ${dateText(same.receivedOn)} as ${same.grn}.`);

  if (new Set(input.lines.map((line) => line.lineNo)).size !== input.lines.length) refuse("The same order line is there twice.");
  if (!input.lines.some((line) => line.acceptedQty + line.rejectedQty > 0)) refuse("Type how many you counted.");

  for (const line of input.lines) {
    const poLine = order.lines.find((one) => one.lineNo === line.lineNo);
    if (!poLine) return refuse(`${order.number} has no line ${line.lineNo}.`);
    if (normalizeUnit(line.unit) !== normalizeUnit(poLine.unit)) {
      refuse(`${order.number} is in ${plural(poLine.unit, 2)}, not ${plural(normalizeUnit(line.unit), 2)}. Count it in ${plural(poLine.unit, 2)}.`);
    }
    for (const count of [line.acceptedQty, line.rejectedQty, line.challanQty ?? 0]) {
      if (count < 0) refuse("A count can't be below zero.");
      if (!Number.isInteger(count)) refuse(`Count whole ${plural(thing(poLine), 2)}. ${number(count)} isn't possible.`);
    }
    const already = receipts.flatMap((receipt) => receipt.lines).filter((one) => one.lineNo === line.lineNo).reduce((sum, one) => sum + one.acceptedQty, 0);
    if (already + line.acceptedQty > poLine.qty) {
      refuse(`${order.number} is for ${countOf(poLine.qty, poLine)}, and ${number(already)} were accepted before. You can accept ${number(Math.max(0, poLine.qty - already))} more. Count the rest as rejected.`);
    }
  }
}

/** Not wrong, but worth seeing before saving. */
export function deliveryWarnings(input: DeliveryInput, order: PurchaseOrder): string[] {
  return input.lines.flatMap((line) => {
    const poLine = order.lines.find((one) => one.lineNo === line.lineNo)!;
    const counted = line.acceptedQty + line.rejectedQty;
    const warnings: string[] = [];
    if (line.challanQty !== null && line.challanQty !== counted) {
      warnings.push(`The challan says ${countOf(line.challanQty, poLine)}, but ${number(counted)} ${counted === 1 ? "was" : "were"} counted. Only what you ${line.rejectedQty > 0 ? "accept" : "counted"} is used.`);
    }
    if (counted > poLine.qty) {
      warnings.push(`${countOf(counted, poLine)} were counted, but ${order.number} is only for ${number(poLine.qty)}. Check the numbers.`);
    }
    return warnings;
  });
}
