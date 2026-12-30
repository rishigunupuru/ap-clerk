/** Turns numbers and names into the plain words used in sentences. */
import type { PoLine } from "../types";

export function plural(word: string, count: number): string {
  if (count === 1 || word === "kg") return word;
  return /(s|x|ch|sh)$/.test(word) ? `${word}es` : `${word}s`;
}

const INDIAN_NUMBERS = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });

/** 10000 -> "10,000" */
export function number(value: number): string {
  return INDIAN_NUMBERS.format(value);
}

type Counted = Pick<PoLine, "unit" | "description">;

/** For things counted in pieces, the thing itself: "Ergonomic mesh chair" -> "chair". Otherwise the unit: "box". */
export function thing(line: Counted): string {
  if (line.unit !== "piece") return line.unit;
  const name = line.description.split(/[\d,(]/)[0].trim();
  return name.split(" ").pop()?.toLowerCase() || "piece";
}

/** "20 chairs" */
export function countOf(qty: number, line: Counted): string {
  return `${number(qty)} ${plural(thing(line), qty)}`;
}

/** ["a", "b", "c"] -> "a, b and c" */
export function list(items: string[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-12" -> "December 2026" */
export function monthName(month: string): string {
  return `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

/** "2026-12-28" -> "28 Dec 2026" */
export function dateText(date: string): string {
  return `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1].slice(0, 3)} ${date.slice(0, 4)}`;
}

/** Only the last four digits of a bank account are ever shown. */
export function ending(account: string): string {
  return `ending ${account.replace(/\s/g, "").slice(-4)}`;
}

/** "Aurora Labs Pvt. Ltd." and "AURORA LABS PRIVATE LIMITED" are the same company. */
export function sameCompany(a: string | null, b: string | null): boolean {
  const key = (name: string | null) =>
    (name ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\b(m s|private|pvt|limited|ltd|llp)\b/g, "").replace(/\s+/g, " ").trim();
  return key(a) !== "" && key(a) === key(b);
}
