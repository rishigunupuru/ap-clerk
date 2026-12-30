/** R9 for services: there is nothing to count, so the buyer confirms the month's work, and it can be billed once. */
import { formatRupees } from "../money";
import type { OtherInvoice, PurchaseOrder } from "../types";
import type { Bill } from "./bill";
import { isDate, isOpen, type Invoice } from "./invoice";
import { choice, fail, notRun, pass, rejectChoice, type RuleResult } from "./results";
import { monthName } from "./words";

/** The month printed on the invoice, or else the month it is dated. */
export function serviceMonthOf({ reading }: Invoice): string | null {
  const printed = reading.serviceMonth.value ?? "";
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(printed)) return printed;
  return isDate(reading.invoiceDate.value) ? reading.invoiceDate.value!.slice(0, 7) : null;
}

export function checkService(invoice: Invoice, order: PurchaseOrder, bill: Bill, onOrder: OtherInvoice[]): RuleResult[] {
  const noDelivery = pass("R9q", "A service has no delivery to match.");
  const month = serviceMonthOf(invoice);
  if (!month) return [notRun("R9", "Not checked: the invoice has no date or service month."), noDelivery];

  // An older open invoice for the same month keeps its claim, so the answer doesn't depend on which is checked first.
  const sameMonth = onOrder.filter((other) => (other.serviceMonth ?? other.invoiceDate?.slice(0, 7)) === month);
  const claims = sameMonth.filter((other) => other.outcome === "approved" || (isOpen(other) && other.seq < invoice.facts.seq));
  const claimed = claims.reduce((sum, other) => sum + other.taxable, 0);
  const confirmed = invoice.facts.serviceConfirmations
    .filter((confirmation) => confirmation.poNumber === order.number && confirmation.month === month)
    .reduce((sum, confirmation) => sum + confirmation.amount, 0);
  const missing = bill.taxable - (confirmed - claimed);

  const name = monthName(month);
  if (missing <= 100) return [pass("R9", `The ${name} work is confirmed (${formatRupees(confirmed)}) and covers the ${formatRupees(bill.taxable)} billed.`), noDelivery];

  const reject = rejectChoice("Reject, this work can't be billed", "wrong_invoice");
  const confirm = (label: string, tone: "main" | "plain") => choice(label, { type: "confirm_service", month, amount: missing }, tone);
  const details = { expected: `${formatRupees(Math.max(0, confirmed - claimed))} left to bill for ${name}`, found: `${formatRupees(bill.taxable)} billed`, atRisk: Math.min(missing, bill.taxable) };

  if (claims.length > 0) {
    const sentence = `${formatRupees(bill.taxable)} billed for ${name}, but ${claims[0].invoiceNumber ?? "another invoice"} already bills that month (${formatRupees(claimed)} of ${formatRupees(confirmed)} confirmed).`;
    return [fail("R9", sentence, {
      role: "buyer", text: `${sentence} Was there extra work worth ${formatRupees(missing)}?`,
      choices: [reject, confirm("Yes, there was extra work", "plain")],
    }, details), noDelivery];
  }
  const sentence = confirmed === 0
    ? `${formatRupees(bill.taxable)} billed for ${name}, but nobody has confirmed that month's work on ${order.number}.`
    : `${formatRupees(bill.taxable)} billed for ${name}, but only ${formatRupees(confirmed)} of work is confirmed on ${order.number}.`;
  return [fail("R9", sentence, {
    role: "buyer", text: `${sentence} Was the work done?`,
    choices: [confirm(confirmed === 0 ? "Yes, the work was done" : `Yes, confirm ${formatRupees(missing)} more`, "main"), reject],
  }, details), noDelivery];
}
