/**
 * Whose goods are they? Counts, for each order line, what was accepted and how much of it this invoice may bill.
 * The answer must not depend on which invoice is checked first, so every other open invoice is counted too.
 */
import { cleanNumber, normalizeUnit } from "../text";
import type { OtherInvoice, PoLine, PurchaseOrder, Receipt, ReceiptLine } from "../types";
import { billedQuantities, type Bill } from "./bill";
import { decisionsOf } from "./decisions";
import { isOpen, type Invoice } from "./invoice";

export interface GoodsLine {
  poLine: PoLine;
  billed: number;
  /** Accepted and rejected on the deliveries this invoice may use. */
  accepted: number;
  rejected: number;
  /** What is left of the accepted goods for this invoice. */
  free: number;
  /** Other open invoices that want the same goods. */
  rivals: number;
  rivalQty: number;
  /** Set when a delivery was counted in another unit, so it can't be used: "packet". */
  otherUnit: string | null;
}

export interface GoodsCount {
  lines: GoodsLine[];
  /** Challan numbers printed on the invoice. */
  challans: string[];
  /** Deliveries the receiver could still say came with this invoice. */
  linkable: Receipt[];
}

export function countGoods({ facts, reading }: Invoice, order: PurchaseOrder, bill: Bill, onOrder: OtherInvoice[]): GoodsCount {
  const receipts = facts.receipts.filter((receipt, i, all) =>
    receipt.poNumber === order.number && all.findIndex((other) => other.grn === receipt.grn) === i);
  const approved = onOrder.filter((other) => other.outcome === "approved");
  const open = onOrder.filter(isOpen);

  // A delivery is linked to an invoice by the supplier's challan number, or by our receiver through its GRN number.
  const deliveriesFor = (names: string[]) => {
    const wanted = names.map(cleanNumber).filter((name) => name !== "");
    return receipts.filter((receipt) => wanted.includes(cleanNumber(receipt.grn)) || wanted.includes(cleanNumber(receipt.challanNo)));
  };
  const namesOneOf = (other: OtherInvoice, deliveries: Receipt[]) =>
    deliveriesFor(other.challanNumbers).some((delivery) => deliveries.includes(delivery));
  const leftOn = (deliveries: Receipt[], poLine: PoLine) =>
    Math.max(0, acceptedOn(deliveries, poLine) - billedBy(approved.filter((other) => namesOneOf(other, deliveries)), poLine));

  const challans = reading.challanNumbers.map((field) => field.value ?? "").filter((name) => cleanNumber(name) !== "");
  const assigned = decisionsOf(facts.decisions, "assign_delivery").map((d) => d.action.grn).filter((grn) => grn !== "");
  const isLinked = challans.length + assigned.length > 0;
  const mine = isLinked ? deliveriesFor([...challans, ...assigned]) : receipts;

  // Goods on a delivery that another open invoice names are kept for that invoice.
  const linkedOthers = open.filter((other) => other.challanNumbers.length > 0);
  const keptForOthers = (poLine: PoLine) => {
    const claims = linkedOthers.map((other) => Math.min(billedBy([other], poLine), leftOn(deliveriesFor(other.challanNumbers), poLine)));
    return Math.min(sum(claims), leftOn(deliveriesFor(linkedOthers.flatMap((other) => other.challanNumbers)), poLine));
  };

  // Who else wants the same goods? When our receiver chose the delivery, that beats an invoice that only prints its challan.
  const chosenByReceiver = (other: OtherInvoice) => receipts.some((receipt) => other.challanNumbers.includes(receipt.grn));
  const rivals = !isLinked ? open.filter((other) => other.challanNumbers.length === 0)
    : open.filter((other) => namesOneOf(other, mine) && (assigned.length === 0 || chosenByReceiver(other)));

  const lines = billedQuantities(bill).map(({ lineNo, qty }): GoodsLine => {
    const poLine = order.lines.find((line) => line.lineNo === lineNo)!;
    const freeOnOrder = acceptedOn(receipts, poLine) - billedBy(approved, poLine);
    const inOtherUnit = mine.flatMap((receipt) => receipt.lines).find((line) => line.lineNo === lineNo && !sameUnit(line, poLine));
    const free = isLinked ? Math.min(freeOnOrder, leftOn(mine, poLine)) : freeOnOrder - keptForOthers(poLine);
    return {
      poLine, billed: qty,
      accepted: acceptedOn(mine, poLine),
      rejected: sum(linesFor(mine, poLine).map((line) => line.rejectedQty)),
      free: Math.max(0, free),
      rivals: rivals.filter((other) => billedBy([other], poLine) > 0).length,
      rivalQty: billedBy(rivals, poLine),
      otherUnit: inOtherUnit ? normalizeUnit(inOtherUnit.unit) : null,
    };
  });
  return { lines, challans, linkable: receipts.filter((receipt) => !assigned.includes(receipt.grn)) };
}

/** Only goods counted in the order's own unit are used: 120 packets never cover 120 boxes. */
function sameUnit(line: ReceiptLine, poLine: PoLine): boolean {
  return normalizeUnit(line.unit) === normalizeUnit(poLine.unit);
}

function linesFor(receipts: Receipt[], poLine: PoLine): ReceiptLine[] {
  return receipts.flatMap((receipt) => receipt.lines).filter((line) => line.lineNo === poLine.lineNo && sameUnit(line, poLine));
}

export function acceptedOn(receipts: Receipt[], poLine: PoLine): number {
  return sum(linesFor(receipts, poLine).map((line) => line.acceptedQty));
}

function billedBy(invoices: OtherInvoice[], poLine: PoLine): number {
  return sum(invoices.flatMap((other) => other.billed).filter((line) => line.lineNo === poLine.lineNo).map((line) => line.qty));
}

function sum(numbers: number[]): number {
  return numbers.reduce((total, value) => total + value, 0);
}

/** Quantities can be fractions (10.5 kg), so a tiny difference is not a shortage. */
export function moreThan(a: number, b: number): boolean {
  return a - b > 0.0001;
}
