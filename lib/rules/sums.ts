/** Adds up the amounts printed on an invoice. */
import { within1Rupee } from "../money";
import type { Paise, Reading } from "../types";

export function linesTotal(reading: Reading): Paise {
  return reading.lines.reduce((sum, line) => sum + (line.amount ?? 0), 0);
}

export function taxOn(reading: Reading): Paise {
  return (reading.cgst.value ?? 0) + (reading.sgst.value ?? 0) + (reading.igst.value ?? 0);
}

/** Amount before tax + GST + round-off. This is what the total should say. */
export function expectedTotal(reading: Reading): Paise {
  return (reading.taxable.value ?? 0) + taxOn(reading) + (reading.roundOff.value ?? 0);
}

export function sumsAddUp(reading: Reading): boolean {
  const { value: taxable } = reading.taxable;
  const { value: total } = reading.total;
  return taxable !== null && total !== null && within1Rupee(linesTotal(reading), taxable) && within1Rupee(expectedTotal(reading), total);
}
