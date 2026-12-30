/** The rows of the comparison table that don't need the purchase order: supplier, tax, duplicates, sums and bank account. */
import { formatRupees, within1Rupee } from "../../money";
import { expectedTotal, linesTotal, taxOn } from "../../rules/sums";
import { dateText } from "../../rules/words";
import type { Check, Decision, Facts, PurchaseOrder, Reading, ReadingQuality, Vendor } from "../../types";
import type { OriginalInvoice } from "../../views";
import { indiaDate } from "../clock";

/** Everything a comparison may look at. */
export interface Compared {
  facts: Facts;
  decision: Decision;
  /** With people's corrections in it. */
  reading: Reading;
  quality: ReadingQuality;
  original: OriginalInvoice | null;
  /** "changed on 31 Dec by Asha and Farhan", when two people changed the bank account on our record. */
  bankChange?: string | null;
}

/** What the invoice says, what our record says, and a small line under the first when it needs explaining. */
export type Values = [invoice: string, record: string, note?: string];

export function compareBuyer({ facts, reading }: Compared, { found, expected }: Check): Values {
  if (found && expected) return [`${found[0].toUpperCase()}${found.slice(1)}`, expected];
  return [`Tax invoice to ${reading.buyerName.value ?? reading.buyerGstin.value}`, facts.company.name];
}

export function compareSupplier(all: Compared): Values {
  return [all.reading.supplierName.value ?? "Not printed", vendorOf(all)?.name ?? "Not on our list"];
}

export function compareTaxNumber(all: Compared): Values {
  return [all.reading.supplierGstin.value ?? "Not printed", vendorOf(all)?.gstin ?? "No record"];
}

export function compareDuplicate({ reading, original }: Compared, { status }: Check): Values {
  const { value: total } = reading.total;
  const says = `${reading.invoiceNumber.value ?? "No number"}, ${total === null ? "no total" : formatRupees(total)}`;
  if (!original) return [says, status === "note" ? "A bill that looks alike" : "No other bill like it"];
  const approved = original.approvedAt ? `, approved ${dateText(indiaDate(original.approvedAt))}` : "";
  return [says, `${original.invoiceNumber ?? "No number"}, ${formatRupees(original.total)}${approved}`];
}

export function compareGst(all: Compared, check: Check, order: PurchaseOrder | null): Values {
  if (check.status === "fail") return [check.found!, check.expected!];
  const { cgst, sgst, igst, lines } = all.reading;
  const type = igst.value ? "IGST" : cgst.value || sgst.value ? "CGST and SGST" : "No GST";
  const says = withRate(type, lines.map((line) => line.gstRate));
  const vendor = vendorOf(all);
  if (!vendor) return [says, "No record"];
  const due = vendor.stateCode === all.facts.company.stateCode ? "Same state, so CGST and SGST" : "Other state, so IGST";
  return [says, withRate(due, order?.lines.map((line) => line.gstRate) ?? [])];
}

/** "IGST at 18%". The rate is left out when there isn't exactly one. */
function withRate(type: string, rates: (number | null)[]): string {
  const known = [...new Set(rates.filter((rate) => rate !== null))];
  return known.length === 1 ? `${type} at ${known[0]}%` : type;
}

export function compareSums({ reading, quality }: Compared, check: Check): Values {
  // Only text that gives orders to the reader comes with both values.
  if (check.found && check.expected) return [check.found, check.expected];
  const [differs] = quality.disagreements;
  if (differs) return [`Read as ${differs.first ?? "nothing"} and as ${differs.second ?? "nothing"}`, "Both readings must agree"];
  if (quality.quotesNotFound.length > 0) return ["A value that isn't in the PDF's text", "Every value must be in the PDF"];
  if (quality.isScan && quality.readings < 2) return ["Read once", "A scan must be read twice"];

  const { value: taxable } = reading.taxable;
  const { value: total } = reading.total;
  if (taxable === null) return ["No amount before tax", "Both amounts are needed"];
  if (total === null) return ["No total", "Both amounts are needed"];
  if (!within1Rupee(linesTotal(reading), taxable)) return [`${formatRupees(taxable)} before tax`, `The lines add up to ${formatRupees(linesTotal(reading))}`];
  if (!within1Rupee(expectedTotal(reading), total)) return [`${formatRupees(total)} in total`, `The amounts add up to ${formatRupees(expectedTotal(reading))}`];
  const roundOff = reading.roundOff.value ?? 0;
  if (Math.abs(roundOff) > 100) return [`Round-off of ${formatRupees(roundOff)}`, "At most ₹1"];
  return [`${formatRupees(taxable)} + ${formatRupees(taxOn(reading))} GST`, check.status === "fail" ? "One line doesn't add up" : `Adds up to ${formatRupees(total)}`];
}

export function compareBank(all: Compared, { found }: Check): Values {
  const printed = all.reading.bankAccount.value;
  const says = printed ? endsWith(printed) : "Not printed";
  const vendor = vendorOf(all);
  if (!vendor) return [says, "No record"];
  if (found?.startsWith("IFSC")) return [found, `IFSC ${vendor.ifsc}`];
  // Another account is printed somewhere, and Claude didn't return it as the bank account.
  if (found?.startsWith("Also")) return [found, endsWith(vendor.bankAccount)];
  return [says, `${endsWith(vendor.bankAccount)}${all.bankChange ? `, ${all.bankChange}` : ""}`];
}

const endsWith = (account: string) => `Ends ${account.replace(/\s/g, "").slice(-4)}`;

function vendorOf({ facts, decision }: Compared): Vendor | undefined {
  return facts.vendors.find((one) => one.code === decision.vendorCode);
}
