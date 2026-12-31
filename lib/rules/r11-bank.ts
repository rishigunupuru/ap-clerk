/**
 * R11: is the printed bank account the one in our records?
 * Money only ever goes to the account in our records, never to one just because it is printed on an invoice.
 */
import { personFor } from "../people";
import { cleanNumber } from "../text";
import type { Choice, Vendor } from "../types";
import { reasonOf, twoPeople } from "./decisions";
import type { Invoice } from "./invoice";
import { choice, fail, note, pass, rejectChoice, type RuleResult } from "./results";
import { ending } from "./words";

export function checkBank({ facts, reading, quality }: Invoice, vendor: Vendor): RuleResult {
  const printed = cleanNumber(reading.bankAccount.value);
  const ifsc = cleanNumber(reading.ifsc.value);
  const onFile = ending(vendor.bankAccount);
  const isKnown = (account: string) => cleanNumber(account) === cleanNumber(vendor.bankAccount);

  const accountDiffers = printed !== "" && !isKnown(printed);
  const ifscDiffers = ifsc !== "" && ifsc !== cleanNumber(vendor.ifsc);
  const unread = quality.otherAccountNumbers.find((account) => !isKnown(account) && cleanNumber(account) !== printed);

  if (!accountDiffers && !ifscDiffers && !unread) {
    return printed
      ? pass("R11", `The bank account matches our record (${onFile}).`)
      : note("R11", `No bank account is printed. Payment goes to the account in our records, ${onFile}.`);
  }

  // After two people agreed to a new account, older invoices still show the one before. That isn't a misprint.
  const isPrevious = accountDiffers && (facts.previousAccounts ?? []).some((account) => cleanNumber(account) === printed);
  const problem = isPrevious ? `The invoice shows ${vendor.name}'s previous account, ${ending(printed)}. Our record now has the account ${onFile}.`
    : accountDiffers ? `The invoice asks for payment to an account ${ending(printed)}. Our record has the account ${onFile}.`
    : ifscDiffers ? `The IFSC on the invoice is ${ifsc}. Our record has ${vendor.ifsc}.`
    : `The file also shows an account ${ending(unread!)}. Our record has the account ${onFile}.`;
  const details = { expected: `Account ${onFile}`, found: accountDiffers ? `Account ${ending(printed)}` : ifscDiffers ? `IFSC ${ifsc}` : `Also an account ${ending(unread!)}`, atRisk: reading.total.value ?? undefined };

  const { first, second } = twoPeople(facts.decisions, ["bank_misprint", "bank_genuine"]);
  if (first?.action.type === "bank_misprint" && second) {
    return note("R11", `${problem} ${first.personName} and ${second.personName} ${isPrevious ? "agreed to use the new one" : "confirmed a misprint"}. Payment goes to the account in our records, ${onFile}.`, details);
  }

  if (first && !second) {
    const paysOnFile = first.action.type === "bank_misprint";
    const view = isPrevious
      ? paysOnFile ? "says to pay the account in our records, not the previous one" : `says ${vendor.name} still uses the previous account`
      : paysOnFile ? "says it's a misprint" : `says ${vendor.name} really changed banks`;
    const agree = paysOnFile
      ? choice(`Agree, pay the account in our records, ${onFile}`, { type: "bank_misprint" })
      : choice(`Agree, change our record to the account ${ending(printed)}`, { type: "bank_genuine" });
    return fail("R11", `${problem} ${first.personName} ${view}. ${personFor("finance_lead").name} must agree too.`, {
      role: "finance_lead", text: `${first.personName} ${view}${reasonOf(first)}. Do you agree?`, choices: [agree, rejectChoice("Reject as suspected fraud", "fraud")],
    }, details);
  }

  // Our record can only be changed to an account that was actually read.
  const [payLabel, changeLabel] = isPrevious
    ? [`Previous account: pay the one in our records, ${onFile}`, "They still use it: change our record back"]
    : [`Misprint: pay the account in our records, ${onFile}`, "They changed banks: update our record"];
  const genuine: Choice[] = accountDiffers ? [choice(changeLabel, { type: "bank_genuine" }, "plain", true)] : [];
  return fail("R11", problem, {
    role: "ap_reviewer",
    text: `Call ${vendor.name} on ${vendor.phoneOnFile}, the number we have in our records. ${isPrevious ? "Which account do they use now?" : accountDiffers ? "Did they change their bank account?" : "Are the bank details on this invoice theirs?"}`,
    choices: [choice(payLabel, { type: "bank_misprint" }, "main", true), ...genuine, rejectChoice("They didn't send this: reject as suspected fraud", "fraud")],
  }, details);
}
