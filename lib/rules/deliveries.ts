/**
 * Whose goods are they? Counts, for each order line, what was accepted and how much of it this invoice may bill.
 * The answer must not depend on which invoice is checked first, so every other open invoice is counted too.
 *
 * An example: 10,000 cartons arrive. SBP-801 bills 4,000, SBP-802 bills 3,500 and SBP-803 bills 2,500. We check SBP-801.
 * - free: accepted, less what approved invoices billed. Nothing is approved yet, so 10,000 are free and 4,000 fit.
 * - shared: the other open invoices want 6,000 of the same cartons. 4,000 + 6,000 is no more than 10,000, so it is approved.
 *   Had only 7,000 arrived, SBP-801 would still fit, but not all three. Then rule R9q asks whose cartons they are.
 * - kept: say SBP-803 names challan DC-313, and 2,500 of the cartons came with it. Those are kept for SBP-803, so 7,500 are
 *   free for the other two, even while SBP-803 waits for its bank account.
 *
 * Deliveries are counted in groups, because challans can overlap. If one invoice names DC-311 and DC-314, and another names
 * DC-314 and DC-315, nobody can say how much of DC-314 each one took. So the first must fit in its own two deliveries, and
 * both together must fit in all three.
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
  /** Where other open invoices want the same goods: what is left there, how many invoices, and how much they bill. */
  shared: { left: number; rivals: number; rivalQty: number };
  /** The approved invoices that billed all of these goods already. Empty while something is left. */
  usedUpBy: string[];
  /** Set when a delivery was counted in another unit, so it can't be used: "packet". */
  otherUnit: string | null;
  /** Deliveries that would help if our receiver said they came with this invoice. */
  linkable: Receipt[];
}

export interface GoodsCount {
  lines: GoodsLine[];
  /** Challan numbers printed on the invoice. */
  challans: string[];
}

export function countGoods({ facts, reading }: Invoice, order: PurchaseOrder, bill: Bill, onOrder: OtherInvoice[]): GoodsCount {
  const receipts = facts.receipts.filter((receipt, i, all) =>
    receipt.poNumber === order.number && all.findIndex((other) => other.grn === receipt.grn) === i);
  const approved = onOrder.filter((other) => other.outcome === "approved");
  const open = onOrder.filter(isOpen);

  // A delivery is linked to an invoice by the supplier's challan number, or by our receiver through its GRN number.
  // An invoice that names no delivery may take goods from any of them.
  const deliveriesFor = (names: string[]) => {
    const wanted = names.map(cleanNumber).filter((name) => name !== "");
    return receipts.filter((receipt) => wanted.includes(cleanNumber(receipt.grn)) || wanted.includes(cleanNumber(receipt.challanNo)));
  };
  const sourcesOf = (other: OtherInvoice) => (namesDelivery(other) ? deliveriesFor(other.challanNumbers) : receipts);

  const challans = reading.challanNumbers.map((field) => field.value ?? "").filter((name) => cleanNumber(name) !== "");
  const assigned = decisionsOf(facts.decisions, "assign_delivery").map((d) => d.action.grn).filter((grn) => grn !== "");
  const isLinked = challans.length + assigned.length > 0;
  const mine = isLinked ? deliveriesFor([...challans, ...assigned]) : receipts;

  /** Accepted in a group of deliveries, less what approved invoices can only have taken from that group. */
  const leftIn = (group: Receipt[], poLine: PoLine) =>
    Math.max(0, acceptedOn(group, poLine) - billedBy(approved.filter((other) => isInside(sourcesOf(other), group)), poLine));
  /** What an invoice with these deliveries can still take. It must fit in every group that includes them. */
  const roomIn = (deliveries: Receipt[], poLine: PoLine) => Math.min(...groupsAround(deliveries, onOrder.map(sourcesOf)).map((group) => leftIn(group, poLine)));
  const claimOf = (other: OtherInvoice, poLine: PoLine) => Math.min(billedBy([other], poLine), roomIn(sourcesOf(other), poLine));

  // Goods on a delivery that another open invoice names are kept for that invoice.
  const linkedOthers = open.filter(namesDelivery);
  const keptForOthers = (poLine: PoLine) =>
    Math.min(sum(linkedOthers.map((other) => claimOf(other, poLine))), roomIn(deliveriesFor(linkedOthers.flatMap((other) => other.challanNumbers)), poLine));

  // Who else wants the same goods? When our receiver chose the delivery, that beats an invoice that only prints its challan.
  const chosenByReceiver = (other: OtherInvoice) => receipts.some((receipt) => other.challanNumbers.includes(receipt.grn));
  const rivals = !isLinked ? open.filter((other) => !namesDelivery(other))
    : linkedOthers.filter((other) => assigned.length === 0 || chosenByReceiver(other));

  const groups = groupsAround(mine, onOrder.map(sourcesOf));
  const lines = billedQuantities(bill).map(({ lineNo, qty }): GoodsLine => {
    const poLine = order.lines.find((line) => line.lineNo === lineNo)!;
    const kept = isLinked ? 0 : keptForOthers(poLine);
    const room = groups.map((group) => {
      const here = rivals.filter((other) => isInside(sourcesOf(other), group) && billedBy([other], poLine) > 0);
      const rivalQty = isLinked ? sum(here.map((other) => claimOf(other, poLine))) : billedBy(here, poLine);
      return { left: Math.max(0, leftIn(group, poLine) - kept), rivals: here.length, rivalQty };
    });
    const free = Math.min(...room.map((group) => group.left));
    const inOtherUnit = mine.flatMap((receipt) => receipt.lines).find((line) => line.lineNo === lineNo && !sameUnit(line, poLine));
    // When goods are short, only a further delivery helps. When it's unclear whose they are, confirming one of ours does too.
    const alreadyCounted = moreThan(qty, free) ? mine : deliveriesFor(assigned);
    const accepted = acceptedOn(mine, poLine);
    const users = approved.filter((other) => isInside(sourcesOf(other), mine) && billedBy([other], poLine) > 0);
    return {
      poLine, billed: qty, free, accepted,
      usedUpBy: accepted > 0 && billedBy(users, poLine) >= accepted ? users.map((other) => other.invoiceNumber ?? "another invoice") : [],
      rejected: sum(linesFor(mine, poLine).map((line) => line.rejectedQty)),
      shared: room.reduce((a, b) => (b.left - b.rivalQty < a.left - a.rivalQty ? b : a)),
      otherUnit: inOtherUnit ? normalizeUnit(inOtherUnit.unit) : null,
      linkable: receipts.filter((receipt) => leftIn(receipts, poLine) > 0 && leftIn([receipt], poLine) > 0 && !alreadyCounted.includes(receipt)),
    };
  });
  return { lines, challans };
}

/**
 * Deliveries can be shared: one invoice names two challans, another only one of them. So we start with our own
 * deliveries and widen the group each time another invoice reaches outside it. Our goods must fit in every group.
 */
function groupsAround(mine: Receipt[], sources: Receipt[][]): Receipt[][] {
  const groups = [mine];
  for (const group of groups) { // also visits the groups added below
    for (const source of sources) {
      const wider = [...new Set([...group, ...source])];
      const overlaps = wider.length < group.length + source.length;
      if (overlaps && !groups.some((known) => known.length === wider.length && isInside(wider, known))) groups.push(wider);
    }
  }
  return groups;
}

function isInside(deliveries: Receipt[], group: Receipt[]): boolean {
  return deliveries.every((delivery) => group.includes(delivery));
}

function namesDelivery(other: OtherInvoice): boolean {
  return other.challanNumbers.some((name) => cleanNumber(name) !== "");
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
