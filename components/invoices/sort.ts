/** The orders in which the Invoices page can show its rows. */
import type { RunListItem } from "@/lib/views";

export const SORTS = {
  needs_person: "Needs a person first",
  amount_high: "Largest amount first",
  amount_low: "Smallest amount first",
  date_new: "Newest invoice first",
  date_old: "Oldest invoice first",
};
export type Sort = keyof typeof SORTS;

/** The server already sends the rows that need a person first. Rows without an amount or a date go last. */
export function sortRuns(runs: RunListItem[], sort: Sort): RunListItem[] {
  if (sort === "needs_person") return runs;
  const dateOf = ({ invoiceDate }: RunListItem) => (invoiceDate === null ? null : Date.parse(invoiceDate));
  const value = (run: RunListItem) => (sort.startsWith("amount") ? run.total : dateOf(run));
  const direction = sort === "amount_low" || sort === "date_old" ? 1 : -1;
  return runs.toSorted((a, b) => {
    const [first, second] = [value(a), value(b)];
    if (first === null || second === null) return Number(first === null) - Number(second === null);
    return (first - second) * direction;
  });
}
