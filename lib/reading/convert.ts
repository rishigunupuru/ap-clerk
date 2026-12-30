/**
 * Turns Claude's printed text into a Reading our rules can use. All the arithmetic is here, in code:
 * removing tax from tax-inclusive prices, and filling in an amount that follows from the ones printed.
 */
import { within1Rupee } from "../money";
import type { Field, ReadLine, Reading } from "../types";
import { parseAccountNumber, parseCode, parseCurrency, parseDate, parseMoney, parseMonth, parsePercent, parsePoNumber, parseQuantity, parseText } from "./parse";
import type { InvoiceAnswer, LineAnswer, PrintedValue } from "./schema";

export function toReading(answer: InvoiceAnswer): Reading {
  const pricesIncludeTax = answer.pricesIncludeTax === true;
  const invoiceRate = parsePercent(answer.gstRate?.text);
  const lines = answer.lines.map((line, i) => toLine(line, i + 1, invoiceRate, pricesIncludeTax));

  return {
    docType: answer.docType ?? "other",
    invoiceNumber: toField(answer.invoiceNumber, parseText),
    invoiceDate: toField(answer.invoiceDate, parseDate),
    currency: toField(answer.currency, parseCurrency),
    supplierName: toField(answer.supplierName, parseText),
    supplierGstin: toField(answer.supplierGstin, parseCode),
    buyerName: toField(answer.buyerName, parseText),
    buyerGstin: toField(answer.buyerGstin, parseCode),
    poNumber: toField(answer.poNumber, (text) => parsePoNumber(text, answer.poNumber?.quote ?? "")),
    challanNumbers: answer.challanNumbers.map((challan) => toField(challan, parseText)).filter((challan) => challan.value !== null),
    serviceMonth: toField(answer.servicePeriod, parseMonth),
    bankAccount: toField(answer.bankAccount, parseAccountNumber),
    ifsc: toField(answer.ifsc, parseCode),
    pricesIncludeTax,
    lines,
    taxable: answer.taxable ? toField(answer.taxable, parseMoney) : sumOfLines(lines),
    cgst: toField(answer.cgst, parseMoney),
    sgst: toField(answer.sgst, parseMoney),
    igst: toField(answer.igst, parseMoney),
    roundOff: toField(answer.roundOff, parseMoney),
    total: toField(answer.total, parseMoney),
  };
}

/** Keeps the printed words even when they can't be converted, so a person can see what was there. */
function toField<T>(printed: PrintedValue | null, parse: (text: string) => T | null): Field<T> {
  if (!printed) return { value: null, source: null, page: null };
  return { value: parse(printed.text), source: printed.quote || printed.text, page: printed.page };
}

function toLine(line: LineAnswer, lineNo: number, invoiceRate: number | null, pricesIncludeTax: boolean): ReadLine {
  const quantity = parseQuantity(line.qty);
  const gstRate = parsePercent(line.gstRate) ?? invoiceRate;
  const { unitPrice, amount } = preTax(quantity.qty, parseMoney(line.unitPrice), parseMoney(line.amount), pricesIncludeTax ? gstRate : 0);
  return {
    lineNo,
    description: line.description?.trim() ?? "",
    itemCode: line.itemCode && parseText(line.itemCode),
    hsn: line.hsn && parseText(line.hsn),
    unit: line.unit ?? quantity.unit,
    qty: quantity.qty,
    unitPrice,
    amount,
    gstRate,
    source: line.quote,
    page: line.page,
  };
}

/**
 * Price and amount before tax, in paise. A missing one is worked out from the other.
 * Rounding happens once, at the end: 3 x 100.00 with 18% tax inside is 254.24, not 3 x 84.75 = 254.25.
 * `taxInside` is the GST percent included in the prices, 0 when there is none, null when it isn't known.
 */
export function preTax(qty: number | null, printedPrice: number | null, printedAmount: number | null, taxInside: number | null) {
  if (taxInside === null) return { unitPrice: null, amount: null };
  const price = printedPrice ?? (printedAmount !== null && qty ? printedAmount / qty : null);
  const amount = printedAmount ?? (printedPrice !== null && qty !== null ? printedPrice * qty : null);

  const divideBy = 1 + taxInside / 100;
  // Some invoices print prices with tax but line amounts without it. Then the amount is already right.
  const expected = price !== null && qty !== null ? price * qty : null;
  const amountIsPreTax = amount !== null && expected !== null && !within1Rupee(amount, expected) && within1Rupee(amount, expected / divideBy);

  return {
    unitPrice: price === null ? null : Math.round(price / divideBy),
    amount: amount === null ? null : Math.round(amountIsPreTax ? amount : amount / divideBy),
  };
}

/** Used when no pre-tax total is printed. The source stays null, because these words are not on the page. */
function sumOfLines(lines: ReadLine[]): Field<number> {
  const amounts = lines.map((line) => line.amount);
  const complete = amounts.length > 0 && amounts.every((amount) => amount !== null);
  return { value: complete ? amounts.reduce((sum, amount) => sum + amount, 0) : null, source: null, page: null };
}
