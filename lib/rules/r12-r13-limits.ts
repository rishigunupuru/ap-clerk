/** R12 and R13: the two limits that are off until a policy sets them. A large total, and an old invoice. */
import { formatRupees } from "../money";
import type { Paise } from "../types";
import { decisionsOf } from "./decisions";
import { isDate, type Invoice } from "./invoice";
import { choice, fail, note, notRun, pass, rejectChoice, type RuleResult } from "./results";

export function checkSignoff({ facts }: Invoice, total: Paise): RuleResult {
  const limit = facts.settings.financeSignoffAbove;
  if (limit === null) return pass("R12", "The policy sets no amount for this.");
  if (total <= limit) return pass("R12", `${formatRupees(total)} is within the ${formatRupees(limit)} limit.`);

  const sentence = `${formatRupees(total)} is above ${formatRupees(limit)}, so the finance lead must sign it off.`;
  const [signed] = decisionsOf(facts.decisions, "finance_signoff");
  if (signed) return note("R12", `${formatRupees(total)} is above ${formatRupees(limit)}. ${signed.personName} signed it off.`);
  return fail("R12", sentence, {
    role: "finance_lead", text: `This invoice is for ${formatRupees(total)}, above the ${formatRupees(limit)} limit. Every other check passed. Do you sign it off?`,
    choices: [choice(`Sign off ${formatRupees(total)}`, { type: "finance_signoff" }), rejectChoice("Reject", "other", true)],
  }, { expected: `Up to ${formatRupees(limit)}`, found: formatRupees(total) });
}

export function checkAge({ facts, reading }: Invoice): RuleResult {
  const limit = facts.settings.maxInvoiceAgeDays;
  if (limit === null) return pass("R13", "The policy sets no age limit.");
  const date = reading.invoiceDate.value;
  if (!date || !isDate(date)) return notRun("R13", "Not checked: the invoice has no date.");

  const days = Math.round((Date.parse(facts.today) - Date.parse(date)) / 86_400_000);
  if (days <= limit) return pass("R13", `The invoice is ${days} days old. The limit is ${limit}.`);

  const [accepted] = decisionsOf(facts.decisions, "accept_age");
  if (accepted) return note("R13", `The invoice is ${days} days old, over the ${limit}-day limit. ${accepted.personName} accepted it.`);
  const sentence = `The invoice is ${days} days old. The limit is ${limit}.`;
  return fail("R13", sentence, {
    role: "ap_reviewer", text: `${sentence} Do you still accept it?`,
    choices: [choice("Accept the old invoice", { type: "accept_age" }, "main", true), rejectChoice("Reject, it's too old", "other", true)],
  }, { expected: `At most ${limit} days old`, found: `${days} days old` });
}
