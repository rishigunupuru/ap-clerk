/**
 * Table parts. On phones each row turns into a small block with two columns, so no table scrolls sideways.
 * The roles are written out because browsers drop them when a row is no longer shown as a table row.
 */
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Skeleton } from "./skeleton";

interface TableProps {
  label: string;
  head: ReactNode;
  children: ReactNode;
  /** The cells of a last row with totals. */
  foot?: ReactNode;
  className?: string;
}

export function Table({ label, head, children, foot, className = "" }: TableProps) {
  return (
    <table role="table" aria-label={label} className={`w-full border-collapse max-md:block ${className}`}>
      <thead role="rowgroup" className="max-md:sr-only"><tr role="row">{head}</tr></thead>
      <tbody role="rowgroup" className="max-md:block">{children}</tbody>
      {foot && <tfoot role="rowgroup" className="border-t border-rule bg-sunken font-medium max-md:block"><Row>{foot}</Row></tfoot>}
    </table>
  );
}

export function Th({ number = false, className = "", ...rest }: { number?: boolean } & ComponentProps<"th">) {
  return (
    <th scope="col" role="columnheader" {...rest}
      className={`border-y border-rule bg-sunken px-2 py-2 text-xs font-medium whitespace-nowrap text-ink-faint first:pl-4 last:pr-4 ${number ? "text-right" : "text-left"} ${className}`} />
  );
}

/** Set `selected` on the row whose details are open. */
export function Row({ selected = false, className = "", ...rest }: { selected?: boolean } & ComponentProps<"tr">) {
  const look = selected ? "bg-accent-wash shadow-[inset_2px_0_0_var(--color-accent)]" : "has-[.row-link]:hover:bg-sunken";
  return (
    <tr role="row" {...rest}
      className={`relative border-b border-rule last:border-b-0 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1 max-md:px-4 max-md:py-3.5 ${look} ${className}`} />
  );
}

interface TdProps extends ComponentProps<"td"> {
  /** Money and quantities: right-aligned, with digits of equal width. */
  number?: boolean;
  /** On phones, takes the whole width instead of one of the two columns. */
  wide?: boolean;
  /** On phones, shown before the value because the column heading is gone, e.g. "Invoice says". */
  label?: string;
}

export function Td({ number = false, wide = false, label, className = "", children, ...rest }: TdProps) {
  return (
    <td role="cell" {...rest}
      className={`align-top max-md:block md:px-2 md:py-2.5 md:first:pl-4 md:last:pr-4 ${number ? "text-right whitespace-nowrap tabular-nums" : ""} ${wide ? "max-md:col-span-2 max-md:text-left" : ""} ${className}`}>
      {label && <span aria-hidden="true" className="text-ink-faint md:hidden">{label}: </span>}
      {children}
    </td>
  );
}

/** A link that makes its whole row clickable. Use one per row, in the first cell. */
export function RowLink({ className = "", ...rest }: ComponentProps<typeof Link>) {
  return (
    <Link {...rest}
      className={`row-link font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent ${className}`} />
  );
}

/** One row across the whole table: "No invoices match". */
export function EmptyRow({ columns, children }: { columns: number; children: ReactNode }) {
  return (
    <tr role="row" className="max-md:block">
      <td role="cell" colSpan={columns} className="px-4 py-8 text-center text-ink-soft max-md:block">{children}</td>
    </tr>
  );
}

/** Grey bars while the rows load, in the place the rows will take. */
export function LoadingRows({ columns, rows = 5 }: { columns: number; rows?: number }) {
  return Array.from({ length: rows }, (_, row) => (
    <Row key={row} aria-hidden="true">
      {Array.from({ length: columns }, (_, column) => <Td key={column} className="md:py-4"><Skeleton className={column % 2 ? "w-16" : "w-28"} /></Td>)}
    </Row>
  ));
}
