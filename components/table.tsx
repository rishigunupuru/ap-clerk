/** A plain table: thin rules, left-aligned words, right-aligned figures. */
import type { ComponentProps } from "react";

export function Table({ label, children }: { label: string; children: React.ReactNode }) {
  return <table aria-label={label} className="w-full border-collapse text-sm">{children}</table>;
}

interface CellProps {
  /** Right-aligned, with digits of equal width. */
  number?: boolean;
}

export function Th({ number = false, className = "", ...rest }: CellProps & ComponentProps<"th">) {
  return (
    <th scope="col" {...rest}
      className={`border-b border-rule-strong py-2 pr-3 align-bottom text-xs font-medium text-ink-soft last:pr-0 ${number ? "text-right" : "text-left"} ${className}`} />
  );
}

export function Td({ number = false, className = "", ...rest }: CellProps & ComponentProps<"td">) {
  return (
    <td {...rest}
      className={`border-b border-rule py-2.5 pr-3 align-top last:pr-0 ${number ? "text-right tabular-nums whitespace-nowrap" : ""} ${className}`} />
  );
}
