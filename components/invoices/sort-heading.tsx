/** A table heading that sorts. The first click puts the highest first, the second the lowest, the third goes back to the usual order. */
import { Icon } from "@/components/icons";
import { Th } from "@/components/ui/table";
import type { Sort } from "./sort";

export interface Sorting { sort: Sort; onSort: (sort: Sort) => void }

interface SortHeadingProps extends Sorting {
  label: string;
  high: Sort;
  low: Sort;
  number?: boolean;
  className?: string;
}

export function SortHeading({ label, sort, onSort, high, low, number, className }: SortHeadingProps) {
  const next = sort === high ? low : sort === low ? "needs_person" : high;
  const isOn = sort === high || sort === low;
  return (
    <Th number={number} className={className} aria-sort={sort === high ? "descending" : sort === low ? "ascending" : "none"}>
      {/* Phones hide the headings and sort with the menu above the list, so the button must go too. */}
      <span className="md:hidden">{label}</span>
      <button type="button" onClick={() => onSort(next)} className={`inline-flex items-center gap-1 hover:text-ink max-md:hidden ${isOn ? "text-ink" : ""}`}>
        {label}<Icon name="chevron-down" size={12} className={`${isOn ? "" : "text-ink-ghost"} ${sort === low ? "rotate-180" : ""}`} />
      </button>
    </Th>
  );
}
