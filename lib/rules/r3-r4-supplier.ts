/** R3: do we know and approve this supplier? R4: is the printed tax number valid and the one we have in our records? */
import { cleanNumber, isValidGstin } from "../text";
import type { Vendor } from "../types";
import type { Invoice } from "./invoice";
import { fail, pass, rejectChoice, type RuleResult } from "./results";
import { taxOn } from "./sums";

export function checkSupplier({ reading, vendor }: Invoice): RuleResult {
  const atRisk = reading.total.value ?? undefined;
  const choices = [rejectChoice("Reject, we don't buy from them", "wrong_invoice")];
  if (!vendor) {
    const printed = reading.supplierName.value ?? reading.supplierGstin.value ?? "This supplier";
    return fail("R3", `${printed} isn't on our supplier list.`, {
      role: "procurement", choices,
      text: `${printed} isn't on our supplier list. Reject the invoice, or leave it on hold while you set the supplier up.`,
    }, { expected: "An approved supplier", found: printed, atRisk });
  }
  if (!vendor.approved) {
    return fail("R3", `${vendor.name} is on our list but not approved.`, {
      role: "procurement", choices,
      text: `${vendor.name} isn't approved yet. Reject the invoice, or leave it on hold while you approve the supplier.`,
    }, { expected: "An approved supplier", found: "Not approved", atRisk });
  }
  return pass("R3", `${vendor.name} is an approved supplier.`);
}

export function checkTaxNumber({ reading }: Invoice, vendor: Vendor): RuleResult {
  const gstin = cleanNumber(reading.supplierGstin.value);
  if (gstin === vendor.gstin && isValidGstin(gstin)) return pass("R4", `GSTIN ${gstin} is valid and matches our record.`);

  const sentence = !gstin ? "No supplier GSTIN is printed."
    : !isValidGstin(gstin) ? `GSTIN ${gstin} isn't a real tax number: its check digit is wrong.`
    : `GSTIN ${gstin} isn't the one we have for ${vendor.name}.`;
  // With a wrong GSTIN we can't claim the GST back, so the tax is the money at risk.
  return fail("R4", sentence, {
    role: "tax", text: `${sentence} Ask ${vendor.name} for a corrected invoice?`,
    choices: [rejectChoice("Reject, ask for a corrected invoice", "wrong_invoice")],
  }, { expected: vendor.gstin, found: gstin || "Not printed", atRisk: taxOn(reading) });
}
