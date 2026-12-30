/** The rows of the comparison table that need the purchase order: its number, prices, deliveries and what is left on it. */
import { formatRupees } from "../../money";
import { linesTotal } from "../../rules/sums";
import { countOf, monthName, number, plural, thing } from "../../rules/words";
import { normalizeUnit } from "../../text";
import type { Check, PurchaseOrder, ReadLine } from "../../types";
import type { Compared, Values } from "./compare-invoice";
import { countReceived, usedOn } from "./figures";

const NOT_KNOWN = "Depends on the order";

export function comparePoNumber({ reading }: Compared, { rule, expected }: Check, order: PurchaseOrder | null): Values {
  const printed = reading.poNumber.value;
  if (order) return [printed || "Not printed", order.status === "open" ? `${order.number}, ${order.title}` : `${order.number} is closed`];
  if (printed) return [printed, "Not an order with this supplier"];
  if (rule === "R7") return ["Not printed", "No open order fits"];
  const fitting = fittingOrders(expected);
  return ["Not printed", fitting.length === 0 ? "A PO number is required" : fitting.length === 1 ? `${fitting[0]} fits` : `${fitting.length} open orders fit`];
}

/** R7s names the orders that fit, also after the invoice was rejected. A policy that rejects these names none. */
export function fittingOrders(expected: string | null): string[] {
  return expected?.match(/PO-\d+/g) ?? [];
}

export function comparePrice({ decision, reading }: Compared, _check: Check, order: PurchaseOrder | null): Values {
  const { lines } = reading;
  const amount = formatRupees(linesTotal(reading));
  if (lines.length === 0) return ["No lines read", "No price to compare"];
  if (!order) return [lines.length === 1 && lines[0].qty !== null ? `${amount} for ${countPrinted(lines[0])}` : `${amount} before tax`, NOT_KNOWN];

  const pairs = lines.map((line) => {
    const { how, poLineNos } = decision.lineMatches.find((match) => match.invoiceLineNo === line.lineNo)!;
    return { line, how, poLine: order.lines.find((one) => one.lineNo === poLineNos[0])! };
  });
  const extra = pairs.find(({ how }) => how === "none");
  if (extra) return [`${extra.line.description}, ${formatRupees(extra.line.amount ?? 0)}`, `Not on ${order.number}`];
  if (pairs[0].how === "bundle") {
    const agreed = order.lines.reduce((sum, line) => sum + Math.round(line.qty * line.unitPrice), 0);
    return [`${amount} for the whole order`, `${formatRupees(agreed)} for the whole order`];
  }

  // With several lines, the one that is furthest above its price on the order. If none is, the one furthest below.
  const rise = ({ line, poLine }: (typeof pairs)[number]) => (line.unitPrice ?? poLine.unitPrice) - poLine.unitPrice;
  const highestFirst = pairs.toSorted((a, b) => rise(b) - rise(a));
  const { line, poLine } = rise(highestFirst[0]) > 0 ? highestFirst[0] : highestFirst.at(-1)!;
  const each = `a ${thing(poLine)}`;
  return [line.unitPrice === null ? "No unit price" : `${formatRupees(line.unitPrice)} ${each}`, `${formatRupees(poLine.unitPrice)} ${each}`];
}

export function compareDelivery({ facts, decision, reading }: Compared, check: Check, order: PurchaseOrder | null): Values {
  if (!order) return [reading.lines.map(countPrinted).join(", ") || "No lines read", NOT_KNOWN];
  const { billed } = decision.ledger;
  const lines = order.lines.filter((line) => billed.some((one) => one.lineNo === line.lineNo));
  if (lines.length === 0) return ["No goods billed", "Nothing to receive"];
  // The rule gives no numbers when the units differ, because then they can't be compared.
  if (check.status === "fail" && !check.expected) return [reading.lines.map(countPrinted).join(", "), `Counted in ${plural(lines[0].unit, 2)}`];

  const receipts = facts.receipts.filter((receipt) => receipt.poNumber === order.number);
  const inWords = (qty: number) => (lines.length === 1 ? countOf(qty, lines[0]) : `${number(qty)} ${plural(lines[0].unit, qty)}`);
  const billedQty = billed.reduce((sum, one) => sum + one.qty, 0);
  const accepted = lines.reduce((sum, line) => sum + countReceived(receipts, line).accepted, 0);
  // Enough arrived, but other invoices have used it or want it too.
  if (check.status === "fail" && accepted >= billedQty) return [inWords(billedQty), check.expected!];
  return [inWords(billedQty), accepted === 0 ? "None received yet" : `${inWords(accepted)} received`];
}

/** A service has nothing to count. The buyer confirms how much work was done each month. */
export function compareWork({ facts, decision: { poNumber, ledger: { serviceMonth, taxable } } }: Compared): Values {
  if (!serviceMonth) return ["No month printed", "No month to compare"];
  const confirmed = facts.serviceConfirmations.filter((one) => one.poNumber === poNumber && one.month === serviceMonth)
    .reduce((sum, one) => sum + one.amount, 0);
  return [`${formatRupees(taxable)} for ${monthName(serviceMonth)}`, confirmed === 0 ? "No work confirmed yet" : `${formatRupees(confirmed)} confirmed`];
}

/** The amount as printed. What rule R10 leaves out of it is said in the small line. */
export function compareBalance({ facts, decision: { ledger }, reading }: Compared, _check: Check, order: PurchaseOrder | null): Values {
  if (!order) return [reading.taxable.value === null ? "No amount before tax" : `${formatRupees(reading.taxable.value)} before tax`, NOT_KNOWN];
  const printed = reading.taxable.value ?? ledger.taxable;
  const credited = printed - ledger.taxable;
  const notes = [
    ...(credited > 0 ? [`${formatRupees(credited)} of it is credited.`] : []),
    ...(ledger.acceptedPriceRise > 0 ? [`${formatRupees(ledger.acceptedPriceRise)} of it is above the order price. The price check covers that.`] : []),
  ];
  const left = order.value - usedOn(order, facts.others);
  return [`${formatRupees(printed)} before tax`, `${formatRupees(Math.max(0, left))} left on ${order.number}`, notes.join(" ")];
}

/** "1 set", in the invoice's own unit. */
function countPrinted({ qty, unit }: ReadLine): string {
  if (qty === null) return "No quantity";
  const word = normalizeUnit(unit);
  return word ? `${number(qty)} ${plural(word, qty)}` : number(qty);
}
