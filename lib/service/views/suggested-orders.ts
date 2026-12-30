/**
 * The orders a person can choose from when no PO number is printed, with the reasons for and against each one.
 * To know what would happen after a yes, the real rules are run as if the person had already said it.
 */
import { formatRupees, within1Rupee } from "../../money";
import { personFor } from "../../people";
import { evaluate } from "../../rules";
import { countOf, dateText, list, number, plural } from "../../rules/words";
import type { Facts, HumanDecision, Paise, PurchaseOrder, Question } from "../../types";
import type { SuggestedOrder } from "../../views";
import { countReceived, usedOn } from "./figures";
import { ordersToConfirm } from "./list-item";

export function suggestedOrders(facts: Facts, question: Question | null, taxable: Paise): SuggestedOrder[] {
  const numbers = ordersToConfirm(question);
  return numbers.map((poNumber) => {
    const order = facts.purchaseOrders.find((one) => one.number === poNumber)!;
    const { checks, lineMatches } = evaluate({ ...facts, decisions: [...facts.decisions, sayYes(poNumber, facts.today)] });
    const passes = (rule: string) => checks.find((check) => check.rule === rule)!.status === "pass";
    const { number: poNo, title, value, lines } = order;
    return {
      number: poNo, title, value,
      lines: lines.map(({ lineNo, description, qty, unit, unitPrice }) => ({ lineNo, description, qty, unit, amount: Math.round(qty * unitPrice) })),
      reasons: [
        { fits: true, text: numbers.length === 1 ? "It is the only open order from this supplier that fits." : `It is one of ${numbers.length} open orders from this supplier that fit.` },
        { fits: passes("R10"), text: aboutValue(order, facts, taxable, order.kind === "goods" && lineMatches[0]?.how === "bundle") },
        { fits: passes("R9"), text: `${aboutDelivery(order, facts)}${passes("R9") ? "" : " That doesn't cover this invoice."}` },
      ],
    };
  });
}

function sayYes(poNumber: string, today: string): HumanDecision {
  const { id, name, role } = personFor("ap_reviewer");
  return { id: "if-yes", action: { type: "confirm_po", poNumber }, personId: id, personName: name, role, at: today };
}

/** `isLumpSum` is true when the rules took one amount for the whole order, because it is the same or close. */
function aboutValue(order: PurchaseOrder, facts: Facts, taxable: Paise, isLumpSum: boolean): string {
  if (within1Rupee(order.value, taxable)) return `It is worth ${formatRupees(order.value)} before tax, the same as this invoice.`;
  const left = order.value - usedOn(order, facts.others);
  const more = taxable - order.value;
  if (isLumpSum && left === order.value) return `It is worth ${formatRupees(order.value)} before tax. This invoice is close: ${formatRupees(Math.abs(more))} ${more > 0 ? "more" : "less"}.`;
  return `It has ${formatRupees(Math.max(0, left))} left before tax, and this invoice bills ${formatRupees(taxable)}.`;
}

function aboutDelivery(order: PurchaseOrder, facts: Facts): string {
  if (order.kind === "service") {
    const confirmed = facts.serviceConfirmations.filter((one) => one.poNumber === order.number).reduce((sum, one) => sum + one.amount, 0);
    return `Work worth ${formatRupees(confirmed)} is confirmed on it so far.`;
  }
  const receipts = facts.receipts.filter((receipt) => receipt.poNumber === order.number);
  const days = [...new Set(receipts.map((receipt) => receipt.receivedOn))].sort().map(dateText);
  if (days.length === 0) return "Nothing has been received for it yet.";

  const ordered = order.lines.reduce((sum, line) => sum + line.qty, 0);
  const accepted = order.lines.reduce((sum, line) => sum + countReceived(receipts, line).accepted, 0);
  const inWords = (qty: number) => (order.lines.length === 1 ? countOf(qty, order.lines[0]) : `${number(qty)} ${plural(order.lines[0].unit, qty)}`);
  return accepted >= ordered ? `All ${inWords(ordered)} were received on ${list(days)}.` : `${number(accepted)} of ${inWords(ordered)} were received on ${list(days)}.`;
}
