/**
 * The decision. Takes the facts about one invoice and returns one outcome, one reason and one question.
 * It is a pure function: no database, no clock, no AI. The same facts always give the same answer.
 */
import { formatRupees } from "../money";
import type { Decision, Facts, HumanDecision, OtherInvoice, PurchaseOrder, RuleId, Vendor } from "../types";
import { billedQuantities, workOutBill, type Bill } from "./bill";
import { HEADLINE_ORDER, RULES, ruleInfo } from "./catalog";
import { decisionsOf, reasonOf } from "./decisions";
import { isOpen, prepareInvoice, sameNumber, type Invoice } from "./invoice";
import { matchLines, type OrderMatch } from "./match-lines";
import { checkValidInvoice, findBasicProblem } from "./r1-valid-invoice";
import { checkReading } from "./r2-reading";
import { checkSupplier, checkTaxNumber } from "./r3-r4-supplier";
import { checkGst } from "./r5-gst";
import { checkExactDuplicate, checkPossibleDuplicate } from "./r6-duplicates";
import { checkOrder, findOrder } from "./r7-order";
import { checkPrice, findPriceRises, totalRise } from "./r8-price";
import { checkGoods } from "./r9-goods";
import { checkService, serviceMonthOf } from "./r9-services";
import { checkBalance } from "./r10-balance";
import { checkBank } from "./r11-bank";
import { checkAge, checkSignoff } from "./r12-r13-limits";
import { notRun, type RuleResult } from "./results";
import { ending } from "./words";

export function evaluate(facts: Facts): Decision {
  const invoice = prepareInvoice(facts);
  const { results, skipped, match, bill, priceRise } = runRules(invoice);

  // Every rule is listed. One that had nothing to work with says why.
  const all = RULES.map(({ id }) => results.find((result) => result.check.rule === id) ?? notRun(id, skipped));
  const failed = HEADLINE_ORDER.filter((id) => all.some(({ check }) => check.rule === id && check.status === "fail"));
  const headline = failed[0] ?? null;
  const top = all.find(({ check }) => check.rule === headline);
  const rejection = decisionsOf(facts.decisions, "reject").at(-1);

  const outcome = rejection ? "rejected" : headline ? outcomeOf(headline, facts) : "approved";
  return {
    outcome,
    headline: rejection ? null : headline,
    sentence: rejection ? describeRejection(rejection) : top ? top.check.sentence : describeApproval(invoice, match, bill),
    checks: all.map(({ check }) => check),
    failed,
    question: outcome === "rejected" ? null : top?.question ?? null,
    vendorCode: invoice.vendor?.code ?? null,
    poNumber: match?.order.number ?? null,
    lineMatches: match?.matches ?? [],
    ledger: {
      taxable: bill?.taxable ?? invoice.reading.taxable.value ?? 0,
      total: bill?.total ?? invoice.reading.total.value ?? 0,
      acceptedPriceRise: priceRise,
      billed: bill ? billedQuantities(bill) : [],
      serviceMonth: match?.order.kind === "service" ? serviceMonthOf(invoice) : null,
    },
  };
}

interface Findings {
  results: RuleResult[];
  /** Why the rules that aren't in `results` were not run. */
  skipped: string;
  match: OrderMatch | null;
  bill: Bill | null;
  priceRise: number;
}

/** Runs the rules in three steps. Each step needs something found by the one before: an invoice, a supplier, an order. */
function runRules(invoice: Invoice): Findings {
  const nothing = { match: null, bill: null, priceRise: 0 };

  const basicProblem = findBasicProblem(invoice);
  if (basicProblem) return { ...nothing, results: [basicProblem], skipped: "Not checked: this isn't an invoice we can approve." };

  const { vendor, facts } = invoice;
  const results = [checkValidInvoice(invoice), checkReading(invoice), checkSupplier(invoice), checkExactDuplicate(invoice)];
  if (!vendor) return { ...nothing, results, skipped: "Not checked: we don't know this supplier." };

  const search = findOrder(invoice, vendor);
  const match = search.order && matchLines(invoice.reading, search.order, facts.decisions);
  results.push(
    checkTaxNumber(invoice, vendor), checkGst(invoice, vendor, match), checkPossibleDuplicate(invoice, vendor),
    ...checkOrder(invoice, vendor, search), checkBank(invoice, vendor), checkAge(invoice),
  );
  if (!match) {
    results.push(checkSignoff(invoice, invoice.reading.total.value ?? 0));
    return { ...nothing, results, skipped: "Not checked: we don't know which order this is for." };
  }

  const { order } = match;
  const bill = workOutBill(invoice.reading, match, facts.decisions);
  const onOrder = invoicesOn(order, vendor, invoice);
  const approved = onOrder.filter((other) => other.outcome === "approved");
  const rises = findPriceRises(bill, order);
  const priceRise = totalRise(rises);
  results.push(
    ...checkPrice(facts, order, bill, rises, approved),
    ...(order.kind === "service" ? checkService(invoice, order, bill, onOrder) : checkGoods(invoice, order, bill, onOrder)),
    checkBalance(order, bill, priceRise, approved, facts.decisions),
    checkSignoff(invoice, bill.total),
  );
  return { results, skipped: "", match, bill, priceRise };
}

/** Other invoices on this order. An open copy of this same invoice is left out: only one of the two can ever be approved. */
function invoicesOn(order: PurchaseOrder, vendor: Vendor, { others, reading }: Invoice): OtherInvoice[] {
  return others.filter((other) => other.vendorCode === vendor.code && other.poNumber === order.number
    && !(isOpen(other) && sameNumber(other, reading)));
}

/** Normally the headline rule's own outcome. A "no PO, no pay" policy rejects without asking anyone. */
function outcomeOf(headline: RuleId, facts: Facts): Decision["outcome"] {
  if (headline === "R7s" && facts.settings.missingPo === "reject") return "rejected";
  return ruleInfo(headline).ifNot;
}

function describeApproval({ vendor }: Invoice, match: OrderMatch | null, bill: Bill | null): string {
  return `${formatRupees(bill?.total ?? 0)} to ${vendor?.name} is approved for payment against ${match?.order.number}, to the account on file ${ending(vendor?.bankAccount ?? "")}.`;
}

function describeRejection(rejection: HumanDecision): string {
  const why = { duplicate: "a duplicate", fraud: "suspected fraud", no_po: "no PO number", wrong_invoice: "the invoice is wrong", other: "" };
  const reason = rejection.action.type === "reject" && why[rejection.action.why] ? `: ${why[rejection.action.why]}` : "";
  return `Rejected by ${rejection.personName}${reason}${reasonOf(rejection)}.`;
}
