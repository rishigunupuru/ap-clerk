/** Works out what an invoice really bills on its order: quantities and amounts, after any credit notes. */
import { cleanNumber } from "../text";
import type { HumanDecision, Paise, PoLine, Reading, ReadLine } from "../types";
import { decisionsOf } from "./decisions";
import { wholeOrderPrice, type OrderMatch } from "./match-lines";

export interface BilledLine {
  poLine: PoLine;
  unit: string | null;
  /** Null when the invoice gives an amount without a quantity. */
  qty: number | null;
  unitPrice: Paise | null;
}

export interface Bill {
  /** Goods billed, after credit notes. Empty for services, which are checked by amount. */
  lines: BilledLine[];
  /** Charges that aren't on the order, such as freight. */
  extras: ReadLine[];
  /** One amount for the whole order. The prices in `lines` are then worked out, not printed. */
  isLumpSum: boolean;
  taxable: Paise;
  total: Paise;
}

export function workOutBill(reading: Reading, match: OrderMatch, decisions: HumanDecision[]): Bill {
  const { order, matches } = match;
  const taxable = reading.taxable.value ?? 0;
  const total = reading.total.value ?? 0;
  if (order.kind === "service") return { lines: [], extras: [], isLumpSum: false, taxable, total };

  const lines: BilledLine[] = [];
  const extras: ReadLine[] = [];
  for (const line of reading.lines) {
    const { how, poLineNos } = matches.find((m) => m.invoiceLineNo === line.lineNo)!;
    const covered = order.lines.filter((poLine) => poLineNos.includes(poLine.lineNo));
    if (how === "none") extras.push(line);
    else if (how === "bundle") {
      // A lump sum 1% above the order means every price is 1% higher. Not rounded, so the differences add up to the real one.
      const share = line.amount! / wholeOrderPrice(order);
      lines.push(...covered.map((poLine) => ({ poLine, unit: null, qty: poLine.qty, unitPrice: poLine.unitPrice * share })));
    }
    else lines.push({ poLine: covered[0], unit: line.unit, qty: line.qty, unitPrice: line.unitPrice });
  }

  const credited = takeOffCreditNotes(lines, decisions);
  const taxShare = taxable > 0 ? total / taxable : 1;
  return { lines, extras, isLumpSum: matches[0]?.how === "bundle", taxable: taxable - credited, total: total - Math.round(credited * taxShare) };
}

/** Lowers the quantities and returns the credit before tax. A credit note counts once, and never for more than was billed. */
function takeOffCreditNotes(lines: BilledLine[], decisions: HumanDecision[]): Paise {
  const seen = new Set<string>();
  let credited = 0;
  for (const { action } of decisionsOf(decisions, "credit_note")) {
    const key = `${cleanNumber(action.number)}/${action.lineNo}`;
    const line = lines.find((billed) => billed.poLine.lineNo === action.lineNo);
    if (!cleanNumber(action.number) || seen.has(key) || !line?.qty || action.qty <= 0) continue;
    seen.add(key);
    const qty = Math.min(action.qty, line.qty);
    line.qty -= qty;
    credited += Math.round(qty * (line.unitPrice ?? 0));
  }
  return credited;
}

/** Quantity billed per order line, added up. */
export function billedQuantities({ lines }: Bill): { lineNo: number; qty: number }[] {
  const totals = new Map<number, number>();
  for (const { poLine, qty } of lines) totals.set(poLine.lineNo, (totals.get(poLine.lineNo) ?? 0) + (qty ?? 0));
  return [...totals].map(([lineNo, qty]) => ({ lineNo, qty }));
}
