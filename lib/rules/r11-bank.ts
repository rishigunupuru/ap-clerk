/**
 * R11: is the printed bank account the one on file?
 * Money only ever goes to the account on file, never to one just because it is printed on an invoice.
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
      : note("R11", `No bank account is printed. Payment goes to the account on file, ${onFile}.`);
  }

  const problem = accountDiffers ? `The invoice asks for payment to an account ${ending(printed)}. Our record has the account ${onFile}.`
    : ifscDiffers ? `The IFSC on the invoice is ${ifsc}. Our record has ${vendor.ifsc}.`
    : `The file also shows an account ${ending(unread!)}. Our record has the account ${onFile}.`;
  const details = { expected: `Account ${onFile}`, found: accountDiffers ? `Account ${ending(printed)}` : ifscDiffers ? `IFSC ${ifsc}` : `Also an account ${ending(unread!)}`, atRisk: reading.total.value ?? undefined };

  const { first, second } = twoPeople(facts.decisions, ["bank_misprint", "bank_genuine"]);
  if (first?.action.type === "bank_misprint" && second) {
    return note("R11", `${problem} ${first.personName} and ${second.personName} confirmed a misprint. Payment goes to the account on file, ${onFile}.`, details);
  }

  const fraud = rejectChoice("Reject as suspected fraud", "fraud");
  if (first && !second) {
    const isMisprint = first.action.type === "bank_misprint";
    const view = isMisprint ? "says it's a misprint" : `says ${vendor.name} really changed banks`;
    const agree = isMisprint
      ? choice(`Agree, pay the account on file, ${onFile}`, { type: "bank_misprint" })
      : choice(`Agree, change our record to the account ${ending(printed)}`, { type: "bank_genuine" });
    return fail("R11", `${problem} ${first.personName} ${view}. ${personFor("finance_lead").name} must agree too.`, {
      role: "finance_lead", text: `${first.personName} ${view}${reasonOf(first)}. Do you agree?`, choices: [agree, fraud],
    }, details);
  }

  // Our record can only be changed to an account that was actually read.
  const genuine: Choice[] = accountDiffers ? [choice("They changed banks: update our record", { type: "bank_genuine" }, "plain", true)] : [];
  return fail("R11", problem, {
    role: "ap_reviewer",
    text: `Call ${vendor.name} on ${vendor.phoneOnFile}, the number we have on file. ${accountDiffers ? "Did they change their bank account?" : "Are the bank details on this invoice theirs?"}`,
    choices: [choice(`Misprint: pay the account on file, ${onFile}`, { type: "bank_misprint" }, "main", true), ...genuine, fraud],
  }, details);
}
