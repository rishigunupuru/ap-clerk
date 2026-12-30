/** The draft as rows for a spreadsheet: one journal line per row, with everything a reviewer needs to check it. */
import type { CsvRow } from "@/lib/client/csv";
import type { MonthEndView } from "@/lib/views";

const HEADINGS = [
  "Status", "Posting date", "Reverses on", "Order", "Supplier", "What was received", "Quantity", "Calculation", "Evidence",
  "Debit account", "Credit account", "Amount before tax (INR)", "Why it isn't approved yet",
];

export function csvRows({ rows, total, postingDate, reversesOn, creditAccount }: MonthEndView): CsvRow[] {
  return [
    HEADINGS,
    ...rows.map((row) => [
      "Draft", postingDate, reversesOn, row.poNumber, row.vendorName, row.what, row.quantity, row.calculation, row.evidence,
      row.debitAccount, creditAccount, row.amount / 100, row.why,
    ]),
    ["Total", "", "", "", "", "", "", "", "", "", "", total / 100, "Draft for finance to review. Nothing has been booked."],
  ];
}
