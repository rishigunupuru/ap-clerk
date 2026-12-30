/** Matches each invoice line to a line of the purchase order. */
import { DEFAULT_SETTINGS } from "../demo/data";
import { cleanNumber, descriptionWords, normalizeUnit } from "../text";
import type { LineMatch, Paise, PoLine, PurchaseOrder, Reading, ReadLine } from "../types";

export interface OrderMatch {
  order: PurchaseOrder;
  matches: LineMatch[];
}

/**
 * In order: the item code, the description with the same unit, one lump sum for the whole order.
 * Last, the right item in another unit. It still matches, so that R9 can say the units differ.
 */
export function matchLines(reading: Reading, order: PurchaseOrder): OrderMatch {
  const all = order.lines.map((line) => line.lineNo);

  const matches = reading.lines.map((line): LineMatch => {
    const found = (how: LineMatch["how"], poLineNos: number[], note: string) => ({ invoiceLineNo: line.lineNo, poLineNos, how, note });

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

/** Every line at its agreed price. Unlike the order's value, this never includes an increase that was approved later. */
export function wholeOrderPrice(order: PurchaseOrder): Paise {
  return order.lines.reduce((sum, poLine) => sum + poLine.qty * poLine.unitPrice, 0);
}

/** One lump sum that is close enough to be the whole order. R8 then asks about the difference, under the policy's own limit. */
function isWholeOrder(line: ReadLine, order: PurchaseOrder): boolean {
  const price = wholeOrderPrice(order);
  const mayDiffer = (price * DEFAULT_SETTINGS.smallPriceRisePct) / 100;
  return (line.qty === null || line.qty === 1) && line.amount !== null && Math.abs(line.amount - price) <= mayDiffer;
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
