/** A strip of the few numbers that matter most on a screen. Two per row on phones. */
import type { ReactNode } from "react";
import { Skeleton } from "./skeleton";

export interface KeyFigure {
  label: string;
  /** Null while it loads. */
  value: ReactNode;
  /** Small words after the number, e.g. "of 9". */
  unit?: string;
  /** One line that explains the number. */
  note?: ReactNode;
}

export function KeyFigures({ figures }: { figures: KeyFigure[] }) {
  return (
    // The lines between the figures are the grey background showing through one-pixel gaps.
    // Each figure takes three rows of the grid, so the numbers stay level when one label needs two lines.
    <dl className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-rule bg-rule lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none lg:grid-rows-[repeat(3,auto)]">
      {figures.map(({ label, value, unit, note }) => (
        <div key={label} className="row-span-3 grid grid-rows-subgrid bg-sheet px-4 py-3 max-lg:last:odd:col-span-2 lg:py-3.5">
          <dt className="font-medium text-ink-soft">{label}</dt>
          <dd className="mt-0.5 text-2xl font-semibold [word-spacing:0.08em] lg:text-4xl">
            {value === null ? <Skeleton className="h-4 w-20" /> : value}
            {unit && " "}
            {unit && <span className="text-base font-medium tracking-normal text-ink-faint">{unit}</span>}
          </dd>
          {note && <dd className="mt-0.5 text-xs text-ink-faint">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}
