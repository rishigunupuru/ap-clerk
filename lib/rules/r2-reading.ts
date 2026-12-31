/** R2: can the reading be trusted? The sums must add up, nothing may be in doubt, and nothing in the file may try to steer the reader. */
import { formatRupees, within1Rupee } from "../money";
import type { Choice, EditableField, Paise, ReadLine } from "../types";
import { decisionsOf } from "./decisions";
import type { Invoice } from "./invoice";
import { choice, fail, note, pass, rejectChoice, type RuleResult } from "./results";
import { expectedTotal, linesTotal } from "./sums";
import { number } from "./words";

const FIELD_NAMES: Record<EditableField, string> = {
  invoiceNumber: "invoice number", invoiceDate: "invoice date", supplierGstin: "supplier's GSTIN", poNumber: "PO number",
  bankAccount: "bank account", taxable: "amount before tax", total: "total", cgst: "CGST", sgst: "SGST", igst: "IGST",
  buyerName: "buyer's name", buyerGstin: "buyer's GSTIN", currency: "currency",
};
const isEditable = (field: string): field is EditableField => field in FIELD_NAMES;

interface Problem {
  sentence: string;
  /** What to ask, when it isn't simply the sentence again. */
  ask?: string;
  fixes: Choice[];
  atRisk: Paise | null;
}

export function checkReading(invoice: Invoice): RuleResult {
  const problem = findDoubt(invoice) ?? findLineProblem(invoice) ?? findSumProblem(invoice);
  if (problem) {
    return fail("R2", problem.sentence, {
      role: "ap_reviewer",
      text: problem.ask ?? `${problem.sentence} What should we do?`,
      choices: [...problem.fixes, rejectChoice("Reject, ask for a corrected invoice", "wrong_invoice")],
    }, { atRisk: problem.atRisk ?? undefined });
  }
  if (invoice.quality.instructionText.length > 0) return askAboutInstructions(invoice);
  const how = invoice.quality.isScan ? "Two readings of this scan agree on the key fields" : "The words read are in the PDF";
  return pass("R2", `${how}, and the sums add up to ${formatRupees(invoice.reading.total.value ?? 0)}.`);
}

/** Text that gives orders to the reader never changes a decision, but it is a warning sign about the supplier, so a person must see it. */
function askAboutInstructions({ facts, quality }: Invoice): RuleResult {
  const quote = `"${quality.instructionText[0].replace(/\.$/, "")}"`;
  const words = `the words ${quote}`;
  const [accepted] = decisionsOf(facts.decisions, "accept_text");
  if (accepted) return note("R2", `The sums add up. The file contains ${words}. ${accepted.personName} expected them, and they had no effect.`);
  const sentence = `The file contains ${words}.`;
  return fail("R2", sentence, {
    role: "ap_reviewer", text: `${sentence} The words had no effect. Did you expect them from the supplier?`,
    choices: [choice("Yes, continue with the checks", { type: "accept_text" }, "plain"), rejectChoice("No, reject as suspected fraud", "fraud")],
  }, { expected: "No instructions for the AI", found: quote });
}

/** Two readings that differ, or words that aren't in the PDF. */
function findDoubt({ reading, quality }: Invoice): Problem | null {
  const atRisk = reading.total.value;
  const [difference] = quality.disagreements;
  if (difference) {
    const { field, first, second } = difference;
    const options = [first, second].filter((value): value is string => Boolean(value));
    return {
      sentence: `Two readings of the ${FIELD_NAMES[field]} differ: ${first ?? "nothing"} and ${second ?? "nothing"}.`,
      ask: `Which ${FIELD_NAMES[field]} is on the page?`,
      fixes: [...options.map((value) => choice(`It says ${value}`, { type: "correct_field", field, value }, "plain")), typeIt(field)],
      atRisk,
    };
  }
  const [missing] = quality.quotesNotFound;
  if (missing) {
    const value = isEditable(missing) ? reading[missing].value : null;
    const shown = typeof value === "number" ? formatRupees(value) : value;
    const name = isEditable(missing) ? FIELD_NAMES[missing] : missing;
    return {
      sentence: `The ${name} was read as ${shown ?? "something"}, but those words aren't in the PDF.`,
      ask: `Does the invoice really show this ${name}?`,
      fixes: isEditable(missing) ? [...(shown ? [choice(`Yes, it says ${shown}`, { type: "correct_field", field: missing, value: shown })] : []), typeIt(missing)] : [],
      atRisk,
    };
  }
  if (quality.isScan && quality.readings < 2) {
    return { sentence: "This is a scan and it was read only once, so nothing confirms the reading.", fixes: [], atRisk };
  }
  return null;
}

/** Quantity x price = amount, on every line. A lump sum has neither quantity nor price. */
function findLineProblem({ reading }: Invoice): Problem | null {
  if (reading.lines.length === 0) return { sentence: "No invoice lines were read.", fixes: [], atRisk: reading.total.value };
  for (const line of reading.lines) {
    const { lineNo, qty, unitPrice, amount } = line;
    if (amount === null) return { sentence: `Line ${lineNo} has no amount.`, fixes: [], atRisk: reading.total.value };
    if (qty === null && unitPrice === null) continue;
    if (qty === null || unitPrice === null) return { sentence: `Line ${lineNo} has no ${qty === null ? "quantity" : "price"}.`, fixes: [], atRisk: amount };
    if (qty < 0 || unitPrice < 0) return { sentence: `Line ${lineNo} has a quantity or price below zero.`, fixes: [], atRisk: Math.abs(amount) };
    const expected = Math.round(qty * unitPrice);
    if (Math.abs(expected - amount) > roundingAllowed(line, reading.pricesIncludeTax)) {
      return {
        sentence: `Line ${lineNo}: ${number(qty)} x ${formatRupees(unitPrice)} is ${formatRupees(expected)}, but the invoice says ${formatRupees(amount)}.`,
        fixes: [], atRisk: Math.abs(amount - expected),
      };
    }
  }
  return null;
}

/** ₹1. When tax was taken out of a printed price, that price was rounded, which is up to half a paisa for each unit. */
function roundingAllowed(line: ReadLine, pricesIncludeTax: boolean): Paise {
  return pricesIncludeTax ? Math.max(100, (line.qty ?? 0) / 2) : 100;
}

/** Lines = amount before tax. Amount before tax + GST + round-off = total. */
function findSumProblem({ reading }: Invoice): Problem | null {
  const { value: taxable } = reading.taxable;
  const { value: total } = reading.total;
  if (taxable === null) return { sentence: "The amount before tax is missing.", fixes: [typeIt("taxable")], atRisk: total };
  if (total === null) return { sentence: "The total is missing.", fixes: [typeIt("total")], atRisk: null };

  const lines = linesTotal(reading);
  if (!within1Rupee(lines, taxable)) {
    return {
      sentence: `The lines add up to ${formatRupees(lines)}, but the amount before tax says ${formatRupees(taxable)}.`,
      fixes: [typeIt("taxable")], atRisk: Math.abs(taxable - lines),
    };
  }
  const roundOff = reading.roundOff.value ?? 0;
  if (Math.abs(roundOff) > 100) {
    return { sentence: `The round-off is ${formatRupees(roundOff)}. A real one is never more than ₹1.`, fixes: [], atRisk: Math.abs(roundOff) };
  }
  const expected = expectedTotal(reading);
  const hasNoTax = [reading.cgst, reading.sgst, reading.igst].every((tax) => tax.value === null);
  if (hasNoTax && total - expected > 100) {
    return {
      // Some invoices print only "GST". An Indian tax invoice has to say which kind it is.
      sentence: `The invoice adds ${formatRupees(total - expected)} to the amount before tax, but doesn't say if that is CGST, SGST or IGST.`,
      fixes: [typeIt("igst")], atRisk: total - expected,
    };
  }
  if (!within1Rupee(expected, total)) {
    return {
      sentence: `The amounts add up to ${formatRupees(expected)}, but the total says ${formatRupees(total)}.`,
      fixes: [typeIt("total")], atRisk: Math.abs(total - expected),
    };
  }
  return null;
}

/** An empty value means the screen asks the person to type it. */
function typeIt(field: EditableField): Choice {
  return choice(`Type the ${FIELD_NAMES[field]}`, { type: "correct_field", field, value: "" }, "plain");
}
