/** Matches each invoice line to a line of the purchase order. */
import { cleanNumber, descriptionWords, normalizeUnit } from "../text";
import { within1Rupee } from "../money";
import type { HumanDecision, LineMatch, PoLine, PurchaseOrder, Reading, ReadLine } from "../types";
import { decisionsOf } from "./decisions";

export interface OrderMatch {
  order: PurchaseOrder;
  matches: LineMatch[];
}

/**
 * In order: a person's match, the item code, the description with the same unit, one lump sum equal to the whole order.
 * Last, the right item in another unit. It still matches, so that R9 can say the units differ.
 */
export function matchLines(reading: Reading, order: PurchaseOrder, decisions: HumanDecision[]): OrderMatch {
  const byPerson = decisionsOf(decisions, "match_line");
  const all = order.lines.map((line) => line.lineNo);

  const matches = reading.lines.map((line): LineMatch => {
    const found = (how: LineMatch["how"], poLineNos: number[], note: string) => ({ invoiceLineNo: line.lineNo, poLineNos, how, note });

    const chosen = byPerson.findLast((d) => d.action.invoiceLineNo === line.lineNo && all.includes(d.action.poLineNo));
    if (chosen) return found("person", [chosen.action.poLineNo], `${chosen.personName} matched invoice line ${line.lineNo} to this order.`);

    const byCode = order.lines.find((poLine) => cleanNumber(line.itemCode) !== "" && cleanNumber(line.itemCode) === cleanNumber(poLine.itemCode));
    const alike = order.lines.filter((poLine) => sameItem(line.description, poLine.description));
    const sameUnit = alike.filter((poLine) => unitMatches(line.unit, poLine));
    if (line.qty !== null) {
      if (byCode) return found("item_code", [byCode.lineNo], `Same item code, ${byCode.itemCode}.`);
      if (sameUnit.length === 1) return found("description", [sameUnit[0].lineNo], "Same description and unit.");
    }
    if (reading.lines.length === 1 && isWholeOrder(line, order)) return found("bundle", all, "The invoice bills the whole order as one line.");
    if (order.kind === "service") return found("bundle", all, "Services are checked by amount, not line by line.");
    if (byCode) return found("item_code", [byCode.lineNo], `Same item code, ${byCode.itemCode}.`);
    if (alike.length === 1) return found("description", [alike[0].lineNo], "Same description.");
    return found("none", [], `Invoice line ${line.lineNo} is not on this order.`);
  });
  return { order, matches };
}

/** True when nothing on the invoice is foreign to this order. Used to suggest an order when no PO number is printed. */
export function everyLineFits({ matches }: OrderMatch): boolean {
  return matches.length > 0 && matches.every((match) => match.how !== "none");
}

/** An invoice that prints no unit is taken to use the order's unit. Its quantity and price are still checked. */
export function unitMatches(unit: string | null, poLine: PoLine): boolean {
  return !normalizeUnit(unit) || normalizeUnit(unit) === normalizeUnit(poLine.unit);
}

function isWholeOrder(line: ReadLine, order: PurchaseOrder): boolean {
  const wholeOrder = order.lines.reduce((sum, poLine) => sum + poLine.qty * poLine.unitPrice, 0);
  return (line.qty === null || line.qty === 1) && line.amount !== null && within1Rupee(line.amount, wholeOrder);
}

/** "Hex bolts M12x50" fits "Hex bolt M12 x 50 mm, zinc plated": every word of the shorter one is in the longer one. */
function sameItem(a: string | null, b: string): boolean {
  const [shorter, longer] = [itemWords(a), itemWords(b)].sort((x, y) => x.length - y.length);
  return shorter.length >= 2 && shorter.every((word) => longer.includes(word));
}

/** Splits "M12x50" into its letters and numbers, and drops the plural "s". */
function itemWords(text: string | null): string[] {
  const spaced = (text ?? "").replace(/(\d)(?=[a-z])/gi, "$1 ").replace(/([a-z])(?=\d)/gi, "$1 ");
  return descriptionWords(spaced).map((word) => (word.length > 3 ? word.replace(/s$/, "") : word));
}
