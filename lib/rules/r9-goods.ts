/** R9 for goods: was everything billed also accepted? R9q: is it clear which invoice a delivery belongs to? */
import { personFor } from "../people";
import { normalizeUnit } from "../text";
import type { Choice, OtherInvoice, PoLine, PurchaseOrder, Receipt } from "../types";
import type { Bill } from "./bill";
import { acceptedOn, countGoods, moreThan, type GoodsCount, type GoodsLine } from "./deliveries";
import type { Invoice } from "./invoice";
import { unitMatches } from "./match-lines";
import { choice, fail, notRun, pass, rejectChoice, type RuleResult } from "./results";
import { countOf, list, number, plural } from "./words";

const REJECT = rejectChoice("Reject, ask for a corrected invoice", "wrong_invoice");

export function checkGoods(invoice: Invoice, order: PurchaseOrder, bill: Bill, onOrder: OtherInvoice[]): RuleResult[] {
  const cannotCompare = findUncountable(order, bill);
  if (cannotCompare) {
    return [
      fail("R9", cannotCompare, { role: "receiver", text: `${cannotCompare} Ask the supplier for a corrected invoice?`, choices: [REJECT] }, { atRisk: bill.total }),
      notRun("R9q", "Not checked: the billed quantity can't be compared with a delivery."),
    ];
  }

  const goods = countGoods(invoice, order, bill, onOrder);
  const short = goods.lines.filter((line) => moreThan(line.billed, line.free));
  if (short.length > 0) {
    return [notEnough(short, goods, bill), notRun("R9q", "Not checked: the deliveries don't cover this invoice yet.")];
  }

  const billed = goods.lines.map((line) => countOf(line.billed, line.poLine));
  const covered = pass("R9", billed.length === 0 ? "Nothing on this invoice needs a delivery." : `${list(billed)} billed, and accepted by our receiver.`);
  const unclear = goods.lines.find((line) => moreThan(line.billed + line.rivalQty, line.free));
  return [covered, unclear ? whichInvoice(unclear, goods, bill, invoice) : pass("R9q", "No other open invoice needs these goods.")];
}

/** A line whose quantity can't be compared with a delivery at all: another unit, or no quantity. */
function findUncountable(order: PurchaseOrder, bill: Bill): string | null {
  for (const { unit, poLine, qty } of bill.lines) {
    if (!unitMatches(unit, poLine)) return `Billed in ${plural(normalizeUnit(unit), 2)}, but ${order.number} is in ${plural(poLine.unit, 2)}.`;
    if (qty === null) return `The invoice gives no quantity for ${poLine.description}.`;
  }
  return null;
}

function notEnough(short: GoodsLine[], goods: GoodsCount, bill: Bill): RuleResult {
  const [line] = short;
  const { poLine, billed, accepted, rejected, free } = line;
  const more = short.length > 1 ? ` ${short.length - 1} more ${plural("item", short.length - 1)} on this invoice ${short.length === 2 ? "is" : "are"} short too.` : "";
  const verb = rejected > 0 ? "accepted" : "received";
  const received = accepted === 0 ? `none ${verb}${rejected > 0 ? "" : " yet"}` : `${number(accepted)} ${verb}`;
  const challan = goods.challans.length > 0 ? ` on challan ${list(goods.challans)}` : "";
  const sentence = `${accepted === 0 ? countOf(billed, poLine) : number(billed)} billed, ${received}${challan}.${whyShort(line)}${more}`;

  const credit = Math.min(billed - free, rejected);
  const choices: Choice[] = [
    // The delivery form opens instead, so this empty receipt number is never sent.
    { ...choice("Record a delivery", { type: "assign_delivery", grn: "" }), opens: "delivery" },
    ...(goods.challans.length > 0 ? linkChoices(goods.linkable, poLine) : []),
    ...(credit > 0 ? [choice(`Record a credit note for ${countOf(credit, poLine)} (${personFor("ap_reviewer").name})`, { type: "credit_note", number: "", lineNo: poLine.lineNo, qty: credit }, "plain")] : []),
    REJECT,
  ];
  return fail("R9", sentence, { role: "receiver", text: `${sentence} ${accepted === 0 ? "Have they arrived?" : "Has the rest arrived?"}`, choices }, {
    expected: `${countOf(free, poLine)} left to bill`, found: `${countOf(billed, poLine)} billed`,
    atRisk: short.reduce((sum, item) => sum + Math.round((item.billed - item.free) * priceOf(item.poLine, bill)), 0),
  });
}

function whyShort({ poLine, billed, accepted, rejected, free, otherUnit }: GoodsLine): string {
  const missing = billed - free;
  if (free < accepted) return ` ${number(accepted - free)} of those ${accepted - free === 1 ? "is" : "are"} for other invoices, so ${countOf(missing, poLine)} ${missing === 1 ? "isn't" : "aren't"} covered.`;
  if (rejected > 0) return ` ${countOf(rejected, poLine)} ${rejected === 1 ? "was" : "were"} rejected by our receiver.`;
  if (accepted > 0) return ` ${countOf(missing, poLine)} ${missing === 1 ? "hasn't" : "haven't"} arrived.`;
  return otherUnit ? ` The delivery was counted in ${plural(otherUnit, 2)}, not ${plural(poLine.unit, 2)}.` : "";
}

function whichInvoice({ poLine, billed, free, rivals, rivalQty }: GoodsLine, goods: GoodsCount, bill: Bill, { reading }: Invoice): RuleResult {
  const wanted = billed + rivalQty;
  const sentence = `${countOf(free, poLine)} can still be billed, but ${rivals + 1} open invoices bill ${number(wanted)}.`;
  return fail("R9q", sentence, {
    role: "receiver", text: `${sentence} Which delivery came with ${reading.invoiceNumber.value ?? "this invoice"}?`,
    choices: [
      ...linkChoices(goods.linkable, poLine),
      { ...choice("Record another delivery", { type: "assign_delivery", grn: "" }, "plain"), opens: "delivery" },
      REJECT,
    ],
  }, { expected: `${number(free)} left to bill`, found: `${number(wanted)} billed on ${rivals + 1} invoices`, atRisk: Math.round((wanted - free) * priceOf(poLine, bill)) });
}

/** One button for each delivery that has some of these goods. */
function linkChoices(deliveries: Receipt[], poLine: PoLine): Choice[] {
  return deliveries.filter((delivery) => acceptedOn([delivery], poLine) > 0).map((delivery) =>
    choice(`It came with ${delivery.grn} (${countOf(acceptedOn([delivery], poLine), poLine)})`, { type: "assign_delivery", grn: delivery.grn }, "plain"));
}

function priceOf(poLine: PoLine, bill: Bill): number {
  return bill.lines.find((line) => line.poLine.lineNo === poLine.lineNo)?.unitPrice ?? poLine.unitPrice;
}
