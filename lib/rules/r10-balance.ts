/** R10: is there enough money left on the order? Raising an order needs procurement and then the finance lead. */
import { formatRupees } from "../money";
import { personFor } from "../people";
import type { HumanDecision, OtherInvoice, Paise, PurchaseOrder } from "../types";
import type { Bill } from "./bill";
import { reasonOf, twoPeople } from "./decisions";
import { choice, fail, pass, rejectChoice, type RuleResult } from "./results";

export function checkBalance(order: PurchaseOrder, bill: Bill, priceRise: Paise, approvedOnOrder: OtherInvoice[], decisions: HumanDecision[]): RuleResult {
  // Accepted price rises are left out on both sides, so the same rupee is never flagged twice.
  const used = approvedOnOrder.reduce((sum, other) => sum + other.taxable - other.acceptedPriceRise, 0);
  const billed = bill.taxable - priceRise;
  const left = order.value - used;
  const over = billed - left;
  if (over <= 100) return pass("R10", `This invoice bills ${formatRupees(billed)} of the ${formatRupees(left)} left on ${order.number}${priceRise > 0 ? ", not counting the price rise" : ""}.`);

  const sentence = `This is ${formatRupees(over)} more than is left on ${order.number} (${formatRupees(Math.max(0, left))} left, ${formatRupees(billed)} billed).`;
  const details = { expected: `${formatRupees(Math.max(0, left))} left`, found: `${formatRupees(billed)} billed`, atRisk: over };
  const reject = rejectChoice("Reject, it's over the order", "wrong_invoice");

  // Once two people agree, the order's value itself is raised. If it is still over after that, the question starts again.
  const { first, second } = twoPeople(decisions, ["raise_po"]);
  if (first?.action.type === "raise_po" && !second) {
    const { amount } = first.action;
    return fail("R10", `${sentence} ${first.personName} asked to raise it by ${formatRupees(amount)}. ${personFor("finance_lead").name} must agree too.`, {
      role: "finance_lead", text: `${first.personName} wants to raise ${order.number} by ${formatRupees(amount)}${reasonOf(first)}. Do you agree?`,
      choices: [choice(`Agree, raise it by ${formatRupees(amount)}`, { type: "raise_po", amount }), reject],
    }, details);
  }
  return fail("R10", sentence, {
    role: "procurement", text: `${sentence} Should the order be raised? The finance lead must agree too.`,
    choices: [choice(`Raise ${order.number} by ${formatRupees(over)}`, { type: "raise_po", amount: over }, "main", true), reject],
  }, details);
}
