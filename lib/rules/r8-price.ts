/**
 * R8s and R8: is everything billed at the price on the order?
 * A small rise, or a price so low that it looks like a slip, needs the buyer. A large rise, or a charge that isn't on the order, needs the buyer and then the finance lead.
 */
import { DEFAULT_SETTINGS } from "../demo/data";
import { formatRupees } from "../money";
import { personFor } from "../people";
import type { Facts, OtherInvoice, Paise, PurchaseOrder } from "../types";
import type { Bill, BilledLine } from "./bill";
import { decisionsOf, reasonOf, sinceLastChange, twoPeople } from "./decisions";
import { choice, fail, note, pass, rejectChoice, type RuleResult } from "./results";
import { number, plural, thing } from "./words";

export interface PriceRise {
  amount: Paise;
  /** How far above the agreed price, in percent. Infinite for a charge that isn't on the order. */
  percent: number;
  sentence: string;
}

/** Every line billed above its agreed price. Up to ₹1 on a line is rounding. */
export function findPriceRises(bill: Bill, order: PurchaseOrder): PriceRise[] {
  if (bill.isLumpSum) return [lumpSumRise(bill, order)].filter((rise) => rise.amount > 100);

  const higher = bill.lines.map(({ poLine, qty, unitPrice }) => {
    const agreed = poLine.unitPrice;
    const billed = unitPrice ?? agreed;
    return {
      amount: Math.round((billed - agreed) * (qty ?? 0)),
      percent: agreed > 0 ? ((billed - agreed) / agreed) * 100 : Infinity,
      sentence: `${formatRupees(billed)} a ${thing(poLine)} against ${formatRupees(agreed)} on ${order.number}`,
    };
  });
  const notOnOrder = bill.extras.map((line) => ({
    amount: line.amount ?? 0,
    percent: Infinity,
    sentence: `"${line.description}" isn't on ${order.number}`,
  }));
  return [...higher, ...notOnOrder].filter((rise) => rise.amount > 100);
}

/** The invoice prints one amount for everything, so the difference is one rise and not one for each line. */
function lumpSumRise(bill: Bill, order: PurchaseOrder): PriceRise {
  const amount = aboveOrder(bill);
  const agreed = bill.lines.reduce((sum, { poLine, qty }) => sum + poLine.unitPrice * (qty ?? 0), 0);
  return { amount, percent: (amount / agreed) * 100, sentence: `The whole order is billed at ${formatRupees(amount)} more than ${order.number}` };
}

/** What the lines cost beyond their agreed prices. Below zero when they cost less. */
function aboveOrder(bill: Bill): Paise {
  return Math.round(bill.lines.reduce((sum, { poLine, qty, unitPrice }) => sum + ((unitPrice ?? poLine.unitPrice) - poLine.unitPrice) * (qty ?? 0), 0));
}

export function totalRise(rises: PriceRise[]): Paise {
  return rises.reduce((sum, rise) => sum + rise.amount, 0);
}

/** Lower than this, in percent, and the price looks like a slip. */
const FAR_BELOW = 10;

/** The first line that looks like a slip, in words: "₹1 a box is far below the ₹1,250 on PO-2012." */
function findSlip(bill: Bill, order: PurchaseOrder): { price: string; sentence: string } | null {
  const slip = bill.lines.find(({ poLine, unitPrice }) => unitPrice !== null && unitPrice < poLine.unitPrice * (1 - FAR_BELOW / 100));
  if (!slip) return null;
  const price = priceEach(slip);
  return { price, sentence: `${price} is far below the ${formatRupees(slip.poLine.unitPrice)} on ${order.number}.` };
}

function priceEach({ unitPrice, poLine }: BilledLine): string {
  return `${formatRupees(unitPrice!)} a ${thing(poLine)}`;
}

export function checkPrice(facts: Facts, order: PurchaseOrder, bill: Bill, rises: PriceRise[], approvedOnOrder: OtherInvoice[]): RuleResult[] {
  if (order.kind === "service") {
    const reason = "Services are checked by amount, not by unit price.";
    return [pass("R8s", reason), pass("R8", reason)];
  }
  if (rises.length === 0) return [checkLowPrices(facts, bill, order), pass("R8", `Nothing is above the prices on ${order.number}.`)];

  // A policy can tighten the limits, never loosen them past the defaults.
  const maxPercent = Math.min(facts.settings.smallPriceRisePct, DEFAULT_SETTINGS.smallPriceRisePct);
  const maxAmount = Math.min(facts.settings.smallPriceRisePerPo, DEFAULT_SETTINGS.smallPriceRisePerPo);

  // Earlier rises on the same order count too, so ten small ones can't add up unnoticed.
  const amount = totalRise(rises);
  const earlier = approvedOnOrder.reduce((sum, other) => sum + other.acceptedPriceRise, 0);
  const isSmall = amount + earlier <= maxAmount && rises.every((rise) => rise.percent <= maxPercent + 0.0001);

  const [worst] = [...rises].sort((a, b) => b.amount - a.amount);
  const percent = worst.percent === Infinity ? "" : `, ${number(Math.round(worst.percent * 10) / 10)}% more`;
  const more = bill.isLumpSum ? "" : rises.length > 1 ? ` With ${rises.length - 1} more ${plural("line", rises.length - 1)}, that adds ${formatRupees(amount)}.` : ` That adds ${formatRupees(amount)}.`;
  const before = earlier > 0 ? ` Earlier price rises on this order: ${formatRupees(earlier)}.` : "";
  const slip = findSlip(bill, order);
  const sentence = `${worst.sentence}${percent}.${more}${before}${slip ? ` ${slip.sentence}` : ""}`;
  const details = { expected: `Prices on ${order.number}`, found: `${formatRupees(amount)} more`, atRisk: amount };

  const decisions = sinceLastChange(facts.decisions);
  const reject = rejectChoice("Reject, ask for an invoice at the agreed price", "wrong_invoice");
  const accept = (label: string, needsReason: boolean) => choice(label, { type: "accept_price" }, "main", needsReason);

  if (isSmall) {
    const accepted = decisionsOf(decisions, "accept_price").find((d) => d.role === "buyer");
    return [
      accepted
        ? note("R8s", `${sentence} ${accepted.personName} accepted it.`, details)
        : fail("R8s", sentence, { role: "buyer", text: `${sentence} Do you accept this price?`, choices: [accept(`Accept ${formatRupees(amount)} more`, false), reject] }, details),
      pass("R8", "The price rise is within the small limits."),
    ];
  }

  const small = note("R8s", "The price rise is above the small limits, so two people must accept it.");
  const { first, second } = twoPeople(decisions, ["accept_price"]);
  if (first && second) return [small, note("R8", `${sentence} ${first.personName} and ${second.personName} accepted it.`, details)];
  if (first) {
    return [small, fail("R8", `${sentence} ${first.personName} accepted it. ${personFor("finance_lead").name} must agree too.`, {
      role: "finance_lead", text: `${first.personName} accepted ${formatRupees(amount)} above the order price${reasonOf(first)}. Do you agree?`,
      choices: [accept(`Agree to ${formatRupees(amount)} more`, false), reject],
    }, details)];
  }
  return [small, fail("R8", sentence, {
    role: "buyer", text: `${sentence} Did you agree to this? The finance lead must agree too.`, choices: [accept(`Accept ${formatRupees(amount)} more`, true), reject],
  }, details)];
}

/** Paying a little less than agreed is fine, but worth a note. Paying far less is probably a slip, so the buyer is asked. */
function checkLowPrices(facts: Facts, bill: Bill, order: PurchaseOrder): RuleResult {
  if (bill.isLumpSum && aboveOrder(bill) < -100) return note("R8s", `The whole order is billed at ${formatRupees(-aboveOrder(bill))} less than ${order.number}.`);
  if (bill.isLumpSum) return pass("R8s", `Prices match ${order.number}.`);

  const lower = bill.lines.filter(({ poLine, unitPrice }) => unitPrice !== null && unitPrice < poLine.unitPrice);
  if (lower.length === 0) return pass("R8s", `Prices match ${order.number}.`);

  const slip = findSlip(bill, order);
  if (!slip) return note("R8s", `${priceEach(lower[0])}, below the ${formatRupees(lower[0].poLine.unitPrice)} on ${order.number}.`);

  const confirmed = decisionsOf(sinceLastChange(facts.decisions), "accept_price").find((d) => d.role === "buyer");
  if (confirmed) return note("R8s", `${slip.sentence} ${confirmed.personName} confirmed the price.`);
  const less = lower.reduce((sum, { poLine, qty, unitPrice }) => sum + Math.round((poLine.unitPrice - unitPrice!) * (qty ?? 0)), 0);
  return fail("R8s", slip.sentence, {
    role: "buyer", text: `${slip.sentence} It looks like a slip. Is the price right?`,
    choices: [
      choice(`Yes, ${slip.price} is right`, { type: "accept_price" }, "plain", true),
      rejectChoice("No, ask for a corrected invoice", "wrong_invoice"),
    ],
  }, { expected: `Prices on ${order.number}`, found: `${formatRupees(less)} less`, atRisk: less });
}
