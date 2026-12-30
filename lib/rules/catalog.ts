/**
 * The list of rules: names for the screens, what happens when one fails, and who is asked.
 * The checks themselves are in the r*.ts files.
 */
import type { Outcome, Role, RuleId } from "../types";

export interface RuleInfo {
  id: RuleId;
  name: string;
  /** Passes when... */
  sentence: string;
  /** The invoice's outcome when this is the most important failure. */
  ifNot: Outcome;
  role: Role;
  /** Set when a second, different person must also agree. */
  secondRole: Role | null;
}

export const RULES: RuleInfo[] = [
  { id: "R1", name: "Valid invoice for us", ifNot: "needs_review", role: "ap_reviewer", secondRole: null,
    sentence: "It is a tax invoice, in rupees, addressed to Aurora Labs, with a number, date, supplier and total. If our GSTIN is printed, it is the right one. The date isn't in the future." },
  { id: "R2", name: "Reading is reliable", ifNot: "needs_review", role: "ap_reviewer", secondRole: null,
    sentence: "The sums add up to within ₹1, the round-off is at most ₹1, the quoted words were found in the PDF, and two readings of a scan agree on the key fields. A digital PDF contains no common wording of an instruction to the AI." },
  { id: "R3", name: "Approved supplier", ifNot: "held", role: "procurement", secondRole: null,
    sentence: "The supplier matches our list by tax number, name or alias, and is approved." },
  { id: "R4", name: "Tax number", ifNot: "held", role: "tax", secondRole: null,
    sentence: "The supplier's GSTIN passes its check digit and equals our record." },
  { id: "R5", name: "GST type and rate", ifNot: "held", role: "tax", secondRole: null,
    sentence: "Same state: CGST equals SGST. Other state: IGST only. The rate equals the rate on the purchase order." },
  { id: "R6", name: "Exact duplicate", ifNot: "blocked", role: "ap_reviewer", secondRole: null,
    sentence: "We haven't seen the identical file, or approved an invoice with this supplier, number and financial year." },
  { id: "R6s", name: "Possible duplicate", ifNot: "needs_review", role: "ap_reviewer", secondRole: null,
    sentence: "No other invoice from this supplier looks like the same bill, and it isn't a corrected copy of an open one." },
  { id: "R7", name: "Purchase order", ifNot: "held", role: "procurement", secondRole: null,
    sentence: "The purchase order exists, is open and belongs to this supplier." },
  { id: "R7s", name: "Missing PO number", ifNot: "needs_review", role: "ap_reviewer", secondRole: null,
    sentence: "A PO number is printed. If not, and one or more open orders fit, a person is asked which one it is." },
  { id: "R8s", name: "Small price difference", ifNot: "needs_review", role: "buyer", secondRole: null,
    sentence: "Nothing is above the PO price. A rise within 2%, and within ₹5,000 in total for the order, needs one person. So does a price more than 10% below the order." },
  { id: "R8", name: "Large price rise", ifNot: "held", role: "buyer", secondRole: "finance_lead",
    sentence: "Nothing is above the small-rise limits. Anything beyond them, or not on the order at all, needs two people." },
  { id: "R9", name: "Goods or work received", ifNot: "held", role: "receiver", secondRole: null,
    sentence: "Goods: the quantity billed was accepted and not yet billed. Services: the buyer confirmed the month's work and it isn't billed yet." },
  { id: "R9q", name: "Which invoice is it for?", ifNot: "needs_review", role: "receiver", secondRole: null,
    sentence: "It is clear which invoice a delivery belongs to." },
  { id: "R10", name: "Money left on the order", ifNot: "held", role: "procurement", secondRole: "finance_lead",
    sentence: "What is billed so far plus this invoice is within the order's value before tax." },
  { id: "R11", name: "Bank account", ifNot: "held", role: "ap_reviewer", secondRole: "finance_lead",
    sentence: "The account and IFSC match our record. In a digital PDF, no other account number is printed." },
  { id: "R12", name: "High-value sign-off", ifNot: "needs_review", role: "finance_lead", secondRole: null,
    sentence: "Only if the policy sets an amount: invoices above it have the finance lead's sign-off." },
  { id: "R13", name: "Invoice age", ifNot: "needs_review", role: "ap_reviewer", secondRole: null,
    sentence: "Only if the policy sets a limit: the invoice isn't older than that." },
];

/** When several rules fail, the first one here is shown and asked about. */
export const HEADLINE_ORDER: RuleId[] = [
  "R6", "R1", "R2", "R6s", "R7s", "R11", "R3", "R4", "R5", "R7", "R8", "R10", "R8s", "R9q", "R9", "R13", "R12",
];

export function ruleInfo(id: RuleId): RuleInfo {
  return RULES.find((rule) => rule.id === id)!;
}
