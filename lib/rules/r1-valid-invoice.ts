/** R1: is this a tax invoice, in rupees, addressed to us with our own GSTIN, with the basic fields filled in? */
import { formatRupees } from "../money";
import { cleanNumber } from "../text";
import type { Choice, DocType, Paise, Reading } from "../types";
import { isDate, type Invoice } from "./invoice";
import { choice, fail, pass, rejectChoice, type RuleResult } from "./results";
import { dateText, list, sameCompany } from "./words";

/** What arrived instead of a tax invoice, and what the reviewer can answer. */
const OTHER_DOCUMENTS: Record<Exclude<DocType, "tax_invoice">, [sentence: string, answer: string]> = {
  proforma: ["This is a proforma invoice, not a tax invoice.", "Reject, ask for the tax invoice"],
  credit_note: ["This is a credit note, not a tax invoice.", "Reject, a credit note isn't a bill"],
  delivery_challan: ["This is a delivery challan, not a tax invoice.", "Reject, ask for the tax invoice"],
  other: ["This isn't a tax invoice.", "Reject, it isn't a tax invoice"],
};
const RUPEES = ["INR", "RS", "RUPEES", "RUPEE", "₹"];

/** Something so basic that checking anything else would be pointless. */
export function findBasicProblem({ facts, reading }: Invoice): RuleResult | null {
  const { company } = facts;
  const total = reading.total.value ?? undefined;
  const stop = (sentence: string, label: string, expected: string, found: string) =>
    fail("R1", sentence, { role: "ap_reviewer", text: `${sentence} Reject it?`, choices: [rejectChoice(label, "wrong_invoice")] }, { expected, found, atRisk: total });

  if (reading.docType !== "tax_invoice") {
    const [sentence, answer] = OTHER_DOCUMENTS[reading.docType] ?? OTHER_DOCUMENTS.other;
    return stop(sentence, answer, "Tax invoice", reading.docType?.replace("_", " ") ?? "Unknown");
  }
  const currency = reading.currency.value;
  if (currency && !isRupees(currency)) {
    return stop(`The invoice is in ${currency}, not rupees.`, "Reject, ask for an invoice in rupees", "INR", currency);
  }
  const buyer = reading.buyerName.value || reading.buyerGstin.value;
  const buyerIsUs = sameCompany(reading.buyerName.value, company.name) || cleanNumber(reading.buyerGstin.value) === company.gstin;
  if (buyer && !buyerIsUs) {
    return stop(`The invoice is addressed to ${buyer}, not ${company.name}.`, "Reject, it isn't for us", company.name, buyer);
  }
  return null;
}

function isRupees(currency: string): boolean {
  return RUPEES.includes(currency.toUpperCase().replace(/[^A-Z₹]/g, ""));
}

/** The missing fields, each with the button that fills it in. An empty value means the person types it. */
function missingFields({ facts, reading }: Invoice): { name: string; fix: Choice }[] {
  const missing: { name: string; fix: Choice }[] = [];
  const add = (name: string, label: string, field: "invoiceNumber" | "invoiceDate" | "supplierGstin" | "total" | "currency" | "buyerName", value = "") =>
    missing.push({ name, fix: choice(label, { type: "correct_field", field, value }) });

  if (!cleanNumber(reading.invoiceNumber.value)) add("invoice number", "Type the invoice number", "invoiceNumber");
  if (!isDate(reading.invoiceDate.value)) add("invoice date", "Type the invoice date", "invoiceDate");
  if (!reading.supplierName.value && !reading.supplierGstin.value) add("supplier", "Type the supplier's GSTIN", "supplierGstin");
  if (reading.total.value === null) add("total", "Type the total", "total");
  if (!reading.currency.value) add("currency", "Yes, it's in rupees", "currency", "INR");
  if (!reading.buyerName.value && !reading.buyerGstin.value) add("buyer's name", `Yes, it's addressed to ${facts.company.name}`, "buyerName", facts.company.name);
  return missing;
}

export function checkValidInvoice(invoice: Invoice): RuleResult {
  const { reading, facts } = invoice;
  const reject = rejectChoice("Reject, ask for a corrected invoice", "wrong_invoice");

  const missing = missingFields(invoice);
  if (missing.length > 0) {
    const names = list(missing.map((field) => field.name));
    const sentence = `The ${names} ${missing.length === 1 ? "is" : "are"} missing.`;
    return fail("R1", sentence, { role: "ap_reviewer", text: `The ${missing[0].name} wasn't found. Can you see it on the invoice?`, choices: [missing[0].fix, reject] },
      { expected: "All required fields", found: `No ${names}`, atRisk: reading.total.value ?? undefined });
  }

  const date = reading.invoiceDate.value!;
  if (date > facts.today) {
    return fail("R1", `The invoice is dated ${dateText(date)}, which is in the future.`, {
      role: "ap_reviewer",
      text: `The invoice date was read as ${dateText(date)}, but today is ${dateText(facts.today)}. What does the page say?`,
      choices: [choice("Type the correct date", { type: "correct_field", field: "invoiceDate", value: "" }), reject],
    }, { expected: `${dateText(facts.today)} or earlier`, found: dateText(date), atRisk: reading.total.value ?? undefined });
  }

  const ourGstin = reading.buyerGstin.value;
  if (ourGstin && cleanNumber(ourGstin) !== facts.company.gstin) {
    // A scan can be misread. In a digital PDF the number is certain, so the only way out is a corrected invoice.
    const misread = choice(`It says ${facts.company.gstin}`, { type: "correct_field", field: "buyerGstin", value: facts.company.gstin });
    return fail("R1", `The invoice shows our GSTIN as ${ourGstin}, but ours is ${facts.company.gstin}.`, {
      role: "ap_reviewer",
      text: `Our GSTIN is shown as ${ourGstin}. We can't claim the GST back unless it is ${facts.company.gstin}. ${invoice.quality.isScan ? "What does the page say?" : "Reject it?"}`,
      choices: invoice.quality.isScan ? [misread, reject] : [reject],
    }, { expected: facts.company.gstin, found: ourGstin, atRisk: gstOf(reading) });
  }

  const total = reading.total.value!;
  if (total <= 0) {
    return fail("R1", `The total is ${formatRupees(total)}, so there is nothing to approve.`, {
      role: "ap_reviewer", text: "The total isn't above zero. What does the page say?",
      choices: [choice("Type the correct total", { type: "correct_field", field: "total", value: "" }), reject],
    }, { expected: "A total above zero", found: formatRupees(total) });
  }
  return pass("R1", `Tax invoice ${reading.invoiceNumber.value}, dated ${dateText(date)}, for ${formatRupees(total)}.`);
}

/** The GST we could not claim back. */
function gstOf({ cgst, sgst, igst }: Reading): Paise {
  return (cgst.value ?? 0) + (sgst.value ?? 0) + (igst.value ?? 0);
}
