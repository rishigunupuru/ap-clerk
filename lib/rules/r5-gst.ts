/** R5: is it the right kind of GST, at the rate agreed on the purchase order? */
import { formatRupees, within1Rupee } from "../money";
import type { Paise, PoLine, ReadLine, Vendor } from "../types";
import type { Invoice } from "./invoice";
import type { OrderMatch } from "./match-lines";
import { fail, notRun, pass, rejectChoice, type RuleResult } from "./results";
import { taxOn } from "./sums";

export function checkGst({ reading, facts }: Invoice, vendor: Vendor, match: OrderMatch | null): RuleResult {
  const cgst = reading.cgst.value ?? 0;
  const sgst = reading.sgst.value ?? 0;
  const igst = reading.igst.value ?? 0;
  const tax = taxOn(reading);
  const wrong = (sentence: string, expected: string, found: string, atRisk: Paise) =>
    fail("R5", sentence, {
      role: "tax", text: `${sentence} Ask ${vendor.name} for a corrected invoice?`,
      choices: [rejectChoice("Reject, ask for a corrected invoice", "wrong_invoice")],
    }, { expected, found, atRisk });

  if (vendor.stateCode === facts.company.stateCode) {
    if (igst !== 0) return wrong(`IGST of ${formatRupees(igst)} was charged, but the supplier is in our state, so it should be CGST and SGST.`, "CGST and SGST", "IGST", igst);
    if (!within1Rupee(cgst, sgst)) return wrong(`CGST (${formatRupees(cgst)}) and SGST (${formatRupees(sgst)}) should be equal.`, "Equal amounts", `${formatRupees(cgst)} and ${formatRupees(sgst)}`, Math.abs(cgst - sgst));
  } else if (cgst !== 0 || sgst !== 0) {
    return wrong(`CGST and SGST of ${formatRupees(cgst + sgst)} were charged, but the supplier is in another state, so it should be IGST.`, "IGST", "CGST and SGST", cgst + sgst);
  }

  let expectedTax = 0;
  let wrongRate: { printed: number; agreed: number } | null = null;
  for (const line of reading.lines) {
    const agreed = match ? rateOnOrder(line, match) : null;
    const rate = agreed ?? line.gstRate ?? match?.order.lines[0]?.gstRate ?? null;
    if (line.amount === null || rate === null) return notRun("R5", "Not checked: a line has no amount or no GST rate.");
    expectedTax += Math.round((line.amount * rate) / 100);
    if (agreed !== null && line.gstRate !== null && Math.abs(line.gstRate - agreed) > 0.01) wrongRate = { printed: line.gstRate, agreed };
  }

  const difference = tax - expectedTax;
  const amount = formatRupees(Math.abs(difference));
  const adds = within1Rupee(tax, expectedTax);
  if (match && wrongRate) {
    const { printed, agreed } = wrongRate;
    return wrong(`GST is ${printed}% on the invoice but ${agreed}% on ${match.order.number}.${adds ? "" : ` That is ${amount} too ${difference > 0 ? "much" : "little"}.`}`,
      `${agreed}%`, `${printed}%`, Math.abs(difference));
  }
  if (!adds) {
    return wrong(`GST should be ${formatRupees(expectedTax)}, but the invoice charges ${formatRupees(tax)}.`, formatRupees(expectedTax), formatRupees(tax), Math.abs(difference));
  }
  return pass("R5", `GST of ${formatRupees(tax)} is the right type and rate.`);
}

/** The agreed rate for an invoice line. Null for a charge that isn't on the order. A bundle gets the average by value. */
function rateOnOrder(line: ReadLine, { order, matches }: OrderMatch): number | null {
  const lineNos = matches.find((m) => m.invoiceLineNo === line.lineNo)?.poLineNos ?? [];
  const covered = order.lines.filter((poLine) => lineNos.includes(poLine.lineNo));
  if (covered.length === 0) return null;
  const value = (poLine: PoLine) => poLine.qty * poLine.unitPrice;
  const total = covered.reduce((sum, poLine) => sum + value(poLine), 0);
  if (total === 0) return covered[0].gstRate;
  return covered.reduce((sum, poLine) => sum + poLine.gstRate * value(poLine), 0) / total;
}
