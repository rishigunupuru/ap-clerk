/** A short list of names and values in a thin box, such as "Invoice says" and "Our record says". */
import type { ReactNode } from "react";

export function KeyValues({ items, className = "" }: { items: { label: string; value: ReactNode }[]; className?: string }) {
  return (
    <dl className={`divide-y divide-rule rounded-md border border-rule ${className}`}>
      {items.map(({ label, value }) => (
        <div key={label} className="flex justify-between gap-4 px-3 py-2">
          <dt className="text-ink-soft">{label}</dt>
          <dd className="min-w-0 text-right font-medium break-words tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
