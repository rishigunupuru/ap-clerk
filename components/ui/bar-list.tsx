/** Compares a few amounts: one bar each, the largest filling the width. The amount is always written out. */
import { Tooltip } from "./tooltip";

export interface BarItem {
  key: string;
  label: string;
  value: number;
  /** The value as people read it, e.g. "₹4,95,600". */
  text: string;
  /** More about this bar, shown on hover, e.g. the invoices in it. */
  note?: string;
}

export function BarList({ items }: { items: BarItem[] }) {
  const largest = Math.max(...items.map(({ value }) => value));
  return (
    <ul className="grid gap-5">
      {items.map(({ key, label, value, text, note }) => {
        const bar = (
          <>
            <span className="mb-1 flex justify-between gap-3 text-xs text-ink-soft">
              <span>{label}</span><span className="font-medium whitespace-nowrap text-ink tabular-nums">{text}</span>
            </span>
            <span aria-hidden="true" className="block h-2 border-l border-rule-strong">
              <span className="block h-full rounded-r bg-chart group-hover:bg-accent" style={{ width: `${largest === 0 ? 0 : (value / largest) * 100}%` }} />
            </span>
          </>
        );
        return <li key={key}>{note ? <><Tooltip text={note} className="group block">{bar}</Tooltip><span className="sr-only">{note}</span></> : bar}</li>;
      })}
    </ul>
  );
}
