/**
 * The comparison table on the invoice page: for each check, what the invoice says next to what our records say.
 * The rules decide whether a check passes. This file only finds the two values and the words for the last column.
 */
import { formatRupees } from "../../money";
import { personFor } from "../../people";
import { dateText } from "../../rules/words";
import type { Check, CheckStatus, Decision, PurchaseOrder, RuleId, StageKey } from "../../types";
import type { CheckView } from "../../views";
import { stepOf } from "../stages";
import { compareBank, compareBuyer, compareDuplicate, compareGst, compareSums, compareSupplier, compareTaxNumber, type Compared, type Values } from "./compare-invoice";
import { compareBalance, compareDelivery, comparePoNumber, comparePrice, compareWork } from "./compare-order";
import { ordersToConfirm } from "./list-item";

interface Row {
  name: string;
  /** Set when the row only makes sense for one kind of order. */
  only?: PurchaseOrder["kind"];
  /** The first one speaks for the row when both have the same status. */
  rules: RuleId[];
  good: string;
  bad: string;
  /** `check` is the rule that speaks for the row. `order` is null while nobody knows which order this is for. */
  compare: (all: Compared, check: Check, order: PurchaseOrder | null) => Values;
}

const ROWS: Row[] = [
  { name: "Purchase order", rules: ["R7", "R7s"], good: "Match", bad: "No match", compare: comparePoNumber },
  { name: "Price", only: "goods", rules: ["R8", "R8s"], good: "Match", bad: "Not as agreed", compare: comparePrice },
  { name: "Delivery", only: "goods", rules: ["R9", "R9q"], good: "Received", bad: "Not covered", compare: compareDelivery },
  { name: "Work done", only: "service", rules: ["R9"], good: "Confirmed", bad: "Not confirmed", compare: compareWork },
  { name: "Order value", rules: ["R10"], good: "Within the order", bad: "Over the order", compare: compareBalance },
  { name: "Supplier", rules: ["R3"], good: "Approved", bad: "Not approved", compare: compareSupplier },
  { name: "Tax number", rules: ["R4"], good: "Match", bad: "No match", compare: compareTaxNumber },
  { name: "GST type and rate", rules: ["R5"], good: "Match", bad: "No match", compare: compareGst },
  { name: "Duplicates", rules: ["R6", "R6s"], good: "None found", bad: "Duplicate", compare: compareDuplicate },
  { name: "Sums and reading", rules: ["R2"], good: "Correct", bad: "In doubt", compare: compareSums },
  { name: "Valid invoice", rules: ["R1"], good: "Match", bad: "Not valid", compare: compareBuyer },
  { name: "Bank account", rules: ["R11"], good: "Match", bad: "No match", compare: compareBank },
  { name: "High-value sign-off", rules: ["R12"], good: "Within the limit", bad: "Sign-off needed", compare: ({ facts, decision }) =>
    [formatRupees(decision.ledger.total), `Sign-off above ${formatRupees(facts.settings.financeSignoffAbove!)}`] },
  { name: "Invoice age", rules: ["R13"], good: "Within the limit", bad: "Too old", compare: ({ facts, reading }) =>
    [reading.invoiceDate.value ? `Dated ${dateText(reading.invoiceDate.value)}` : "No date", `At most ${facts.settings.maxInvoiceAgeDays} days old`] },
];

/** `notNeeded` are the steps that no longer matter, after a duplicate or a rejection. The table then says the same as the step bar. */
export function compareChecks(all: Compared, notNeeded: StageKey[] = []): CheckView[] {
  const { facts, decision } = all;
  const order = facts.purchaseOrders.find((one) => one.number === decision.poNumber) ?? null;
  const isShown = ({ only, rules: [rule] }: Row) => {
    // R12 and R13 are off until a policy sets a limit. Until then there is nothing to compare.
    if (rule === "R12") return facts.settings.financeSignoffAbove !== null;
    if (rule === "R13") return facts.settings.maxInvoiceAgeDays !== null;
    return only === undefined || only === (order?.kind ?? "goods");
  };
  return ROWS.filter(isShown).map((row) => {
    const check = mostSerious(row.rules.map((rule) => decision.checks.find((one) => one.rule === rule)!));
    const result = resultOf(row, check, decision);
    const [invoiceSays, recordSays, note] = result === NOT_CHECKED ? ["Not compared", "Not compared"] : row.compare(all, check, order);
    const view: CheckView = { rules: row.rules, name: row.name, status: check.status, invoiceSays, invoiceNote: note || null, recordSays, result, sentence: sentenceOf(check, all), atRisk: check.atRisk };
    return notNeeded.includes(stepOf(row.rules[0])) ? { ...view, status: "not_run", result: "Not needed" } : view;
  });
}

/** When two people changed the account, the sentence names them, like the price check does. */
function sentenceOf({ rule, status, sentence }: Check, { bankChange }: Compared): string {
  return rule === "R11" && status === "pass" && bankChange ? `The bank account matches our record, ${bankChange}.` : sentence;
}

const NOT_CHECKED = "Not checked";

const SERIOUS: CheckStatus[] = ["fail", "note", "pass", "not_run"];

function mostSerious(checks: Check[]): Check {
  return checks.toSorted((a, b) => SERIOUS.indexOf(a.status) - SERIOUS.indexOf(b.status))[0];
}

function resultOf({ good, bad }: Row, { rule, status }: Check, { outcome, question }: Decision): string {
  if (status === "pass") return good;
  if (status === "note") return "Noted";
  // The checks that need an order can only run once a person has said which one it is.
  if (status === "not_run") return ordersToConfirm(question).length > 0 ? "Waiting" : NOT_CHECKED;
  return question?.rule === rule && outcome !== "blocked" ? `${personFor(question.role).name} to answer` : bad;
}
