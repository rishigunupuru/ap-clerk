/**
 * Turns one printed value into something code can compare: dates, months, percents, quantities and so on.
 * Each function returns null when the text isn't clearly one value. None of them guesses.
 */
import { cleanNumber } from "../text";
import { parseAmount } from "../money";

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** Trimmed text on one line. "N/A", "Nil" and "-" mean nothing was filled in. */
export function parseText(text: string): string | null {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean === "" || /^(n\.?\/?a\.?|nil|none|not applicable|[-–—.]+)$/i.test(clean) ? null : clean;
}

/** "28-Dec-26", "28/12/2026" (day first, as in India), "28th December, 2026", "Dec 28, 2026" and "2026-12-28". */
export function parseDate(text: string): string | null {
  const s = text.toLowerCase()
    .replace(/^\s*(mon|tue|wed|thu|fri|sat|sun)[a-z]*[\s,]+/, "") // a weekday in front
    .replace(/[\st]+\d{1,2}:\d{2}.*$/, "") // a time behind
    .replace(/(\d)(st|nd|rd|th)\b/g, "$1")
    .trim();

  const yearFirst = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (yearFirst) return makeDate(yearFirst[1], Number(yearFirst[2]), yearFirst[3]);

  const dayFirst = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})$/.exec(s);
  if (dayFirst) return makeDate(dayFirst[3], Number(dayFirst[2]), dayFirst[1]);

  const monthInWords = /^(\d{1,2})[-/.,\s]*([a-z]+)[-/.,'’\s]*(\d{4}|\d{2})$/.exec(s);
  if (monthInWords) return makeDate(monthInWords[3], monthNumber(monthInWords[2]), monthInWords[1]);

  const monthInFront = /^([a-z]+)[-.\s]*(\d{1,2})[,\s]+(\d{4})$/.exec(s);
  if (monthInFront) return makeDate(monthInFront[3], monthNumber(monthInFront[1]), monthInFront[2]);

  return null;
}

/** "December 2026", "Dec-26", "12/2026" or "01/12/2026 to 31/12/2026" become "2026-12". Null when it covers two months. */
export function parseMonth(text: string): string | null {
  const s = text.toLowerCase()
    .replace(/^\s*(for\s+)?(the\s+)?(month\s+)?(of\s+)?/, "")
    .replace(/^\d{1,2}(st|nd|rd|th)?\s*(-|–|to)\s*(?=\d{1,2}(st|nd|rd|th)?\s+[a-z])/, "") // "1 to 31 December 2026"
    .trim();

  const words = /^([a-z]+)[-/.,'’\s]*(\d{4}|\d{2})$/.exec(s);
  if (words) return makeDate(words[2], monthNumber(words[1]), "1")?.slice(0, 7) ?? null;
  const monthFirst = /^(\d{1,2})[-/](\d{4})$/.exec(s);
  if (monthFirst) return makeDate(monthFirst[2], Number(monthFirst[1]), "1")?.slice(0, 7) ?? null;
  const yearFirst = /^(\d{4})[-/](\d{1,2})$/.exec(s);
  if (yearFirst) return makeDate(yearFirst[1], Number(yearFirst[2]), "1")?.slice(0, 7) ?? null;

  const [start, end] = s.split(/\s+(?:to|till|until)\s+|\s+-\s+|\s*[–—]\s*|(?<=\/\d{2,4})-(?=\d)/);
  const month = parseDate(start)?.slice(0, 7) ?? null;
  return end === undefined || parseDate(end)?.slice(0, 7) === month ? month : null;
}

function monthNumber(word: string): number {
  return word.length < 3 ? 0 : MONTHS.findIndex((month) => month.startsWith(word)) + 1;
}

/** Builds "YYYY-MM-DD", or null for a day that doesn't exist, such as 31 February. */
function makeDate(year: string, month: number, day: string): string | null {
  const fullYear = year.length === 2 ? 2000 + Number(year) : Number(year);
  const date = new Date(Date.UTC(fullYear, month - 1, Number(day)));
  const exists = date.getUTCMonth() === month - 1 && date.getUTCDate() === Number(day);
  return exists ? date.toISOString().slice(0, 10) : null;
}

/** An amount in paise. Also understands "(-)0.40", printed for a round-off, and "850.00/box", printed for a price. */
export function parseMoney(text: string | null): number | null {
  return parseAmount(text?.trim().replace(/^\(-\)\s*/, "-").replace(/\s*(\/|\bper\b)\s*[a-z]+\.?$/i, ""));
}

/** "18%" is 18. "CGST 9% + SGST 9%" is 18, because the two halves are the same tax. */
export function parsePercent(text: string | null | undefined): number | null {
  const numbers = (text?.match(/\d+(\.\d+)?/g) ?? []).map(Number);
  const rate = numbers.length === 2 && numbers[0] === numbers[1] ? numbers[0] * 2 : numbers.length === 1 ? numbers[0] : null;
  return rate !== null && rate <= 100 ? rate : null;
}

/** "1,200" or "120 Boxes". The unit is null when only a number is printed. */
export function parseQuantity(text: string | null): { qty: number | null; unit: string | null } {
  const match = /^([\d,]+(?:\.\d+)?)\s*([a-z][a-z. ]*)?$/i.exec(text?.trim() ?? "");
  if (!match) return { qty: null, unit: null };
  return { qty: Number(match[1].replace(/,/g, "")), unit: match[2]?.trim() ?? null };
}

/** The three-letter code for a printed currency: "₹", "Rs." and "Rupees" are all INR. */
export function parseCurrency(text: string): string | null {
  const code = /\b(inr|usd|eur|gbp|aed|sgd|aud|cad|jpy|cny|chf)\b/i.exec(text);
  if (code) return code[1].toUpperCase();
  if (/₹|\brs(?![a-z])|rupee/i.test(text)) return "INR";
  if (/\$|dollar/i.test(text)) return "USD";
  if (/€|euro/i.test(text)) return "EUR";
  if (/£|pound/i.test(text)) return "GBP";
  return parseText(text);
}

const PO_LABEL = /\bp\.?\s*o\b|\bpo\d|purchase\s*order|buyer['’]?s\s*order/i;
const PO_LABEL_THEN_DIGITS = /^(?:(?:p\.?\s*o\.?|purchase\s*order|buyer['’]?s\s*order|number|no|ref)[\s.:#/-]*)+(\d{3,})$/i;

/**
 * "P.O. No 2011" and "PO 2011" become "PO-2011". A bare "2011" does too, but only when the words around it
 * say it is a purchase order. Anything else is kept as printed.
 */
export function parsePoNumber(text: string, quote: string): string | null {
  const clean = parseText(text);
  if (clean === null) return null;
  const withoutDate = clean.replace(/[\s,(]*\b(dated|dt|date)\b.*$/i, "");
  if (/^\d{3,}$/.test(withoutDate) && PO_LABEL.test(quote)) return `PO-${withoutDate}`;
  const digits = PO_LABEL_THEN_DIGITS.exec(withoutDate)?.[1];
  return digits && PO_LABEL.test(withoutDate) ? `PO-${digits}` : clean;
}

/** Bank accounts are often printed in groups: "5020 0022 2000 22". A masked number is kept as printed. */
export function parseAccountNumber(text: string): string | null {
  const joined = text.replace(/[\s-]/g, "");
  return /\d{9,18}/.exec(joined)?.[0] ?? parseText(text);
}

/** GSTIN and IFSC codes, which are sometimes printed with spaces. Words such as "Unregistered" are not a code. */
export function parseCode(text: string): string | null {
  return parseText(text) && /\d/.test(text) ? cleanNumber(text) : null;
}
