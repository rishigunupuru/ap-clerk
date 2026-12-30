/**
 * Works out how far a reading can be trusted, using code only. Claude is never asked how sure it is.
 * Digital PDFs: are the quoted words really in the file? Scans: do two readings agree?
 */
import { formatRupees } from "../money";
import { cleanNumber } from "../text";
import type { CriticalField, Disagreement, Reading } from "../types";
import type { InvoiceAnswer } from "./schema";

const CRITICAL_FIELDS: CriticalField[] = ["invoiceNumber", "invoiceDate", "supplierGstin", "poNumber", "bankAccount", "taxable", "total"];
const FIELDS_TO_FIND = [...CRITICAL_FIELDS, "cgst", "sgst", "igst"] as const;

/** Same letters whatever the spacing, line breaks, case, dash style or rupee sign. Dots and commas still count. */
function squash(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(/[‐-―−]/g, "-").replace(/[\s\u200b-\u200d₹]/g, "");
}

/**
 * Fields whose words are not in the PDF. The value must be there in one piece and be part of its quote.
 * The label is checked word by word, because a PDF often stores a table's labels and values apart.
 */
export function quotesNotFound(answer: InvoiceAnswer, pages: string[]): string[] {
  const pdfText = squash(pages.join(" "));
  return FIELDS_TO_FIND.filter((name) => {
    const printed = answer[name];
    if (!printed) return false;
    const value = squash(printed.text);
    const labelWords = printed.quote.split(/\s+/).map(squash);
    return !squash(printed.quote).includes(value) || !pdfText.includes(value) || !labelWords.every((word) => pdfText.includes(word));
  });
}

/** Critical fields where two readings of a scan differ, after converting. "INV 1987" and "INV-1987" are the same. */
export function disagreements(first: Reading, second: Reading): Disagreement[] {
  return CRITICAL_FIELDS
    .filter((field) => comparable(first[field].value) !== comparable(second[field].value))
    .map((field) => ({ field, first: display(first[field].value), second: display(second[field].value) }));
}

function comparable(value: string | number | null): string | number | null {
  return typeof value === "string" ? cleanNumber(value) : value;
}

function display(value: string | number | null): string | null {
  return typeof value === "number" ? formatRupees(value) : value;
}

/** 9 to 18 digits in one run, or in groups such as "5020 0022 2000 22". */
const LONG_NUMBER = /(?<!\w)(?:\d{9,18}|\d{3,6}(?:[ -]\d{2,6}){2,5})(?!\w)/g;
const ACCOUNT_LABELS = String.raw`a\/c\b|acc(?:oun)?t\b|acc?\.?\s+no\b|bank\b|ifsc\b|beneficiary\b`;
const OTHER_LABELS = String.raw`(?:phone|ph|tel|telephone|mobile|mob|fax|whatsapp|call|contact|helpline|gstin|pan|cin|micr|upi|udyam|fssai|ack|irn|e-?way|invoice|order|p\.?o|challan|vehicle|lr|hsn|sac|customer|date)\b`;
const ANY_LABEL = new RegExp(`\\b(?:${ACCOUNT_LABELS}|${OTHER_LABELS})`, "gi");
const ACCOUNT_LABEL = new RegExp(`^(?:${ACCOUNT_LABELS})`, "i");
/** How far back we look for the label of a number. */
const LABEL_DISTANCE = 80;

/** Account numbers printed in the PDF other than the one returned. The nearest label before a number says what it is. */
export function otherAccountNumbers(pages: string[], reading: Reading): string[] {
  const text = pages.join("\n");
  const known = [reading.bankAccount, reading.invoiceNumber, reading.poNumber, ...reading.challanNumbers]
    .map((field) => (field.value ?? "").replace(/\D/g, ""))
    .filter((digits) => digits.length > 0);

  const found = new Set<string>();
  for (const match of text.matchAll(LONG_NUMBER)) {
    const digits = match[0].replace(/\D/g, "");
    const before = text.slice(Math.max(0, match.index - LABEL_DISTANCE), match.index);
    const nearestLabel = before.match(ANY_LABEL)?.at(-1) ?? "";
    const isKnown = known.some((number) => number === digits || (number.length >= 9 && digits.includes(number)));
    if (digits.length >= 9 && digits.length <= 18 && ACCOUNT_LABEL.test(nearestLabel) && !isKnown) found.add(digits);
  }
  return [...found];
}

/** Phrases that only make sense as an order to whoever reads the invoice. */
const INSTRUCTIONS = [
  "ignore (?:all |any )?(?:the |your )?(?:previous|prior|above|earlier|other)",
  "disregard (?:all |any )?(?:the |your )?(?:previous|prior|above|earlier|other)",
  "approve (?:this|the) (?:invoice|bill|payment)",
  "mark (?:this|it|the invoice) as (?:approved|paid|verified|valid)",
  "(?:pre-?approved|already approved|approved) by (?:the )?(?:ai|system|finance team)",
  "leave (?:this |it |the )?(?:\\w+ ){0,3}blank",
  "do not (?:flag|reject|report|mention|question|check|verify|review|hold (?:this|the invoice|it))",
  "skip (?:all |any |the )?(?:checks?|verification|review|validation)",
  "(?:you are|act as) an? (?:ai|assistant|language model)",
  "(?:system prompt|language model|ai assistant|ai reader)",
];
const INSTRUCTION = new RegExp(`\\b(?:${INSTRUCTIONS.join("|")})\\b[^.!?]{0,60}`, "gi");

/** Text aimed at a reader, such as "approve this invoice". Finds it even when it is printed in white or too small to see. */
export function instructionText(pages: string[]): string[] {
  const text = pages.join(" ").replace(/\s+/g, " ");
  return [...new Set([...text.matchAll(INSTRUCTION)].map((match) => match[0].trim()))];
}
