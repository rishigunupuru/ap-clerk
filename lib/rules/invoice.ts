/** The invoice as the rules see it: people's corrections applied, the supplier found, irrelevant invoices left out. */
import { cleanNumber, financialYear } from "../text";
import type { Facts, OtherInvoice, Reading, ReadingQuality, Vendor } from "../types";
import { applyCorrections, decisionsOf } from "./decisions";
import { sameCompany } from "./words";

export interface Invoice {
  facts: Facts;
  reading: Reading;
  quality: ReadingQuality;
  vendor: Vendor | null;
  /** Other invoices that still count: not rejected, and not an open copy that this one replaces. */
  others: OtherInvoice[];
}

export function prepareInvoice(facts: Facts): Invoice {
  const { reading, quality } = applyCorrections(facts.reading, facts.quality, facts.decisions, facts.today);
  const replaced = decisionsOf(facts.decisions, "replace_earlier").map((d) => d.action.runId);
  const others = facts.others.filter((other) =>
    other.runId !== facts.runId
    && other.outcome !== "rejected"
    && !(replaced.includes(other.runId) && isOpen(other) && sameNumber(other, reading)));
  return { facts, reading, quality, vendor: findVendor(reading, facts.vendors), others };
}

/** Tax number first, because names are often misspelled. Then the name or one of its aliases. */
export function findVendor(reading: Reading, vendors: Vendor[]): Vendor | null {
  const gstin = cleanNumber(reading.supplierGstin.value);
  const name = reading.supplierName.value;
  return vendors.find((vendor) => gstin !== "" && vendor.gstin === gstin)
    ?? vendors.find((vendor) => [vendor.name, ...vendor.aliases].some((known) => sameCompany(known, name)))
    ?? null;
}

/** A real date written as YYYY-MM-DD. JavaScript turns 30 February into 2 March, so the day must come back unchanged. */
export function isDate(text: string | null): boolean {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(text ?? "") ? text! : NaN);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

/** Still waiting for a decision, so it may yet claim goods, work or its invoice number. */
export function isOpen(other: OtherInvoice): boolean {
  return other.outcome !== "approved" && other.outcome !== "blocked";
}

/** The same supplier number, ignoring how it is written. The year is part of the key: a supplier may start its numbers again every April. A missing date counts as the same year. */
export function sameNumber(other: OtherInvoice, reading: Reading): boolean {
  const number = cleanNumber(reading.invoiceNumber.value);
  const date = reading.invoiceDate.value;
  const sameYear = !date || !other.invoiceDate || financialYear(date) === financialYear(other.invoiceDate);
  return number !== "" && cleanNumber(other.invoiceNumber) === number && sameYear;
}
