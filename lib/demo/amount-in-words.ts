/** Writes an amount in words the Indian way, as printed at the foot of most invoices. */
import type { Paise } from "../types";

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen",
  "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const GROUPS: [size: number, name: string][] = [[10000000, "Crore"], [100000, "Lakh"], [1000, "Thousand"], [100, "Hundred"]];

/** 12036000 -> "Rupees One Lakh Twenty Thousand Three Hundred Sixty Only" */
export function amountInWords(paise: Paise, currency: "INR" | "USD"): string {
  const [main, small] = currency === "INR" ? ["Rupees", "Paise"] : ["US Dollars", "Cents"];
  const rest = paise % 100;
  const restWords = rest ? ` and ${numberInWords(rest)} ${small}` : "";
  return `${main} ${numberInWords(Math.floor(paise / 100)) || "Zero"}${restWords} Only`;
}

function numberInWords(n: number): string {
  for (const [size, name] of GROUPS) {
    if (n >= size) return `${numberInWords(Math.floor(n / size))} ${name} ${numberInWords(n % size)}`.trim();
  }
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`.trim();
}
