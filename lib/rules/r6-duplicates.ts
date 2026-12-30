/** R6: have we approved this invoice already? R6s: does it look like another one? */
import { formatRupees, within1Rupee } from "../money";
import { digitsOf } from "../text";
import type { OtherInvoice, Vendor } from "../types";
import { decisionsOf } from "./decisions";
import { isOpen, sameNumber, type Invoice } from "./invoice";
import { choice, fail, note, notRun, pass, rejectChoice, type RuleResult } from "./results";

/** Only an older invoice, or an approved one, can make this one a duplicate. Otherwise two copies would block each other. */
function cameFirst(other: OtherInvoice, seq: number): boolean {
  return other.seq < seq || other.outcome === "approved";
}

export function checkExactDuplicate({ facts, reading, others, vendor }: Invoice): RuleResult {
  const sameFile = others.find((other) => other.sha256 === facts.sha256 && cameFirst(other, facts.seq));
  const approvedBefore = others.find((other) => vendor && other.vendorCode === vendor.code && other.outcome === "approved" && sameNumber(other, reading));
  const original = sameFile ?? approvedBefore;
  if (original) {
    const name = original.invoiceNumber ?? "an earlier invoice";
    const printed = reading.invoiceNumber.value;
    const sentence = sameFile
      ? `This is the identical file we already have as ${name}.`
      : printed === name ? `This is another copy of ${name}, already approved for payment (${formatRupees(original.total)}).`
      : `${printed} is the same invoice as ${name}, already approved for payment (${formatRupees(original.total)}).`;
    return fail("R6", sentence, {
      role: "ap_reviewer", text: `${sentence} A duplicate can't be approved. Reject it?`,
      choices: [rejectChoice("Reject as a duplicate", "duplicate")],
    }, { expected: "A new invoice", found: `Same as ${name}`, atRisk: reading.total.value ?? original.total });
  }
  if (!vendor) return notRun("R6", "Only the file was checked, because we don't know this supplier.");
  return pass("R6", `We haven't approved ${reading.invoiceNumber.value ?? "this invoice"} before.`);
}

export function checkPossibleDuplicate({ facts, reading, others }: Invoice, vendor: Vendor): RuleResult {
  const total = reading.total.value;
  const atRisk = total ?? undefined;
  const earlier = others.filter((other) => other.vendorCode === vendor.code && cameFirst(other, facts.seq));

  const openCopy = earlier.find((other) => isOpen(other) && sameNumber(other, reading));
  if (openCopy) {
    const sentence = `An earlier copy of ${openCopy.invoiceNumber} (${formatRupees(openCopy.total)}) is still open.`;
    return fail("R6s", sentence, {
      role: "ap_reviewer", text: `${sentence} Does this copy replace it?`,
      choices: [
        choice("Yes, use this one and reject the earlier copy", { type: "replace_earlier", runId: openCopy.runId }),
        rejectChoice("No, reject this one", "duplicate"),
      ],
    }, { expected: "One copy of each invoice", found: `Two copies of ${openCopy.invoiceNumber}`, atRisk });
  }

  const date = reading.invoiceDate.value;
  const digits = digitsOf(reading.invoiceNumber.value);
  const lookalike = earlier.find((other) => total !== null && within1Rupee(other.total, total) && !sameNumber(other, reading)
    && ((date !== null && other.invoiceDate === date) || (digits !== "" && digitsOf(other.invoiceNumber) === digits)));
  if (!lookalike) return pass("R6s", `No similar invoice from ${vendor.name}.`);

  const [confirmed] = decisionsOf(facts.decisions, "not_duplicate");
  if (confirmed) return note("R6s", `It looks like ${lookalike.invoiceNumber}, but ${confirmed.personName} confirmed it's a separate invoice.`);

  const shared = lookalike.invoiceDate === date ? "date" : "digits in the number";
  const sentence = `This looks like ${lookalike.invoiceNumber}: the same total (${formatRupees(lookalike.total)}) and the same ${shared}.`;
  return fail("R6s", sentence, {
    role: "ap_reviewer", text: `${sentence} Is it a separate invoice?`,
    choices: [
      choice("Yes, it's a separate invoice", { type: "not_duplicate" }, "main", true),
      rejectChoice("No, reject as a duplicate", "duplicate"),
    ],
  }, { expected: "A different bill", found: `Looks like ${lookalike.invoiceNumber}`, atRisk });
}
