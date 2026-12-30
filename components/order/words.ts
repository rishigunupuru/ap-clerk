/** Words and small sums shared by the order screens. */
import { count, midSentence } from "@/lib/client/format";
import { countOf, number, plural, thing } from "@/lib/rules/words";
import type { OrderView, PersonView } from "@/lib/views";

export type OrderLine = OrderView["lines"][number];
export type OrderInvoice = OrderView["invoices"][number];

const SMALL = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

/** 3 -> "three". From 10 on, digits are easier to read. */
export function inWords(n: number): string {
  return SMALL[n] ?? number(n);
}

/** 3 -> "Three invoices" */
export function invoicesInWords(n: number): string {
  return capitalised(`${inWords(n)} ${count(n, "invoice").split(" ")[1]}`);
}

export function capitalised(text: string): string {
  return text[0].toUpperCase() + text.slice(1);
}

/** "Ravi, stores receiver", but "Asha, AP reviewer". */
export function personInWords({ name, title }: Pick<PersonView, "name" | "title">): string {
  return `${name}, ${midSentence(title)}`;
}

export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export const quantityOf = (invoice: Pick<OrderInvoice, "billed">) => sum(invoice.billed.map(({ qty }) => qty));

/** "cartons", or "pieces" when the order has different things on it. */
export function unitName(lines: OrderLine[], qty = 2): string {
  return lines.length === 1 ? plural(thing(lines[0]), qty) : plural(lines[0].unit, qty);
}

/** "10,000 cartons" */
export function amountOf(qty: number, lines: OrderLine[]): string {
  return lines.length === 1 ? countOf(qty, lines[0]) : `${number(qty)} ${unitName(lines, qty)}`;
}

export const stillToCome = (line: OrderLine) => Math.max(0, line.qty - line.accepted);

/** Rejected invoices are closed, so they no longer use anything from the order. */
export const isActive = ({ outcome }: Pick<OrderInvoice, "outcome">) => outcome !== "rejected" && outcome !== "blocked";

export const isWaiting = ({ outcome }: Pick<OrderInvoice, "outcome">) => outcome === "held" || outcome === "needs_review";

/** SBP-801, 802, 803: the same order in every part of the page, whichever was read first. */
export function byNumber<T extends { invoiceNumber: string | null }>(invoices: T[]): T[] {
  return invoices.toSorted((a, b) => (a.invoiceNumber ?? "").localeCompare(b.invoiceNumber ?? "", "en", { numeric: true }));
}

/** The example these invoices belong to, if any. */
export function exampleOf({ invoices }: OrderView): string | null {
  return invoices.find(({ exampleKey }) => exampleKey)?.exampleKey ?? null;
}
