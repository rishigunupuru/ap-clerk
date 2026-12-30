/** One column per item, for a small set of measurements. Only the tallest is labelled; the others show on hover. */
import { Tooltip } from "./tooltip";

export interface Column {
  key: string;
  /** Shown on hover, e.g. "NOS-360". */
  label: string;
  value: number;
}

interface ColumnChartProps {
  columns: Column[];
  /** What a column measures, under the chart, e.g. "Seconds, one column per invoice". */
  caption: string;
  /** Turns a value into words, e.g. 5.1 into "5.1 s". */
  format: (value: number) => string;
}

export function ColumnChart({ columns, caption, format }: ColumnChartProps) {
  const largest = Math.max(...columns.map(({ value }) => value));
  const top = roundUp(largest);
  const tallest = columns.findIndex(({ value }) => value === largest);
  return (
    <figure>
      <div aria-hidden="true" className="grid grid-cols-[auto_1fr] gap-x-2 text-2xs text-ink-faint tabular-nums">
        <div className="flex h-24 flex-col justify-between text-right">
          {[top, top / 2, 0].map((tick) => <span key={tick} className="flex h-0 items-center justify-end">{tick}</span>)}
        </div>
        <div className="relative h-24">
          {[0, 50, 100].map((height) => <span key={height} style={{ bottom: `${height}%` }} className={`absolute inset-x-0 border-t ${height ? "border-rule" : "border-rule-strong"}`} />)}
          <div className="absolute inset-0 flex">
            {columns.map(({ key, label, value }, i) => (
              <Tooltip key={key} text={`${label}: ${format(value)}`} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end px-0.5">
                {i === tallest && <span className="mb-1 font-medium whitespace-nowrap text-ink">{format(value)}</span>}
                <span style={{ height: `${(value / top) * 100}%` }} className="w-full max-w-3 shrink-0 rounded-t bg-chart group-hover:bg-accent" />
              </Tooltip>
            ))}
          </div>
        </div>
      </div>
      <figcaption className="mt-2 text-2xs text-ink-faint">{caption}</figcaption>
      <ul className="sr-only">{columns.map(({ key, label, value }) => <li key={key}>{label}: {format(value)}</li>)}</ul>
    </figure>
  );
}

/** The next round number that also halves neatly, for the top of the scale: 5.1 becomes 6, 34 becomes 40. */
function roundUp(value: number): number {
  if (value <= 0) return 1;
  const size = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 6, 8, 10].find((step) => step * size >= value)! * size;
}
