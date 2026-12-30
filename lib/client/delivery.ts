/** The delivery form without its looks: what it starts with, and turning what was typed into what is sent. */
import { dateText, number } from "../rules/words";
import type { DeliveryInput, OrderView } from "../views";

/** The delivery example comes with this challan. It is only the supplier's claim, so "You counted" stays empty. */
const EXAMPLE_CHALLAN = { number: "SBP/DC/2207", says: "10,000" };

export interface LineDraft { lineNo: number; challanSays: string; counted: string; rejected: string }
export interface DeliveryDraft { challanNo: string; receivedOn: string; lines: LineDraft[] }

/** Today's date in India, as "2026-12-30". */
export function todayInIndia(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

/** True while the delivery example waits for its delivery. */
export function isDeliveryExample({ receipts, invoices }: OrderView): boolean {
  return receipts.length === 0 && invoices.some((invoice) => invoice.exampleKey === "delivery");
}

export function emptyDraft(order: OrderView, today: string): DeliveryDraft {
  const isExample = isDeliveryExample(order);
  return {
    challanNo: isExample ? EXAMPLE_CHALLAN.number : "",
    receivedOn: today,
    lines: order.lines.map(({ lineNo }) => ({ lineNo, challanSays: isExample ? EXAMPLE_CHALLAN.says : "", counted: "", rejected: "" })),
  };
}

/** "10,000" -> 10000. Empty is null. Anything that isn't a whole number is NaN. */
export function parseQuantity(text: string): number | null {
  const plain = text.replace(/[,\s]/g, "");
  if (plain === "") return null;
  return /^\d+$/.test(plain) ? Number(plain) : NaN;
}

/** What is wrong with the form, by field: "receivedOn", or "counted-1" for line 1. */
export type DeliveryErrors = Record<string, string>;

/** Counted includes the rejected ones, so accepted = counted - rejected. Lines where nothing was counted are left out. */
export function readDraft(draft: DeliveryDraft, order: OrderView, today: string): { delivery: DeliveryInput; errors: DeliveryErrors } {
  const errors: DeliveryErrors = {};
  if (!draft.receivedOn) errors.receivedOn = "Choose the day it arrived.";
  else if (draft.receivedOn > today) errors.receivedOn = "This day hasn't happened yet.";
  else if (draft.receivedOn < order.createdOn) errors.receivedOn = `The order was only created on ${dateText(order.createdOn)}.`;

  const lines = draft.lines.map((line) => {
    const challanQty = parseQuantity(line.challanSays);
    const counted = parseQuantity(line.counted) ?? 0;
    const rejectedQty = parseQuantity(line.rejected) ?? 0;
    if (Number.isNaN(challanQty)) errors[`challanSays-${line.lineNo}`] = "Type a whole number.";
    if (Number.isNaN(counted)) errors[`counted-${line.lineNo}`] = "Type a whole number.";
    if (Number.isNaN(rejectedQty)) errors[`rejected-${line.lineNo}`] = "Type a whole number.";
    if (rejectedQty > counted) errors[`rejected-${line.lineNo}`] = "This is more than you counted.";
    const poLine = order.lines.find((one) => one.lineNo === line.lineNo)!;
    const toCome = Math.max(0, poLine.qty - poLine.accepted);
    if (counted - rejectedQty > toCome) errors[`counted-${line.lineNo}`] = `Only ${number(toCome)} can be accepted. Put the rest under Rejected.`;
    return { lineNo: line.lineNo, unit: poLine.unit, challanQty, acceptedQty: counted - rejectedQty, rejectedQty };
  });

  const arrived = lines.filter((line) => line.acceptedQty + line.rejectedQty > 0);
  if (arrived.length === 0 && Object.keys(errors).length === 0) {
    errors[`counted-${draft.lines[0].lineNo}`] = "Type how many you counted.";
  }
  return { delivery: { poNumber: order.number, challanNo: draft.challanNo.trim() || null, receivedOn: draft.receivedOn, lines: arrived }, errors };
}
