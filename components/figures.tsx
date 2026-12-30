/** Two to four figures side by side, each with a bar drawn to the same scale, so a gap is easy to see. */

export interface Figure {
  label: string;
  value: number;
  text: string;
  /** The part of the value that goes past what is allowed. */
  over?: number;
  /** The figure the page is about. Its bar has the accent colour. */
  isMain?: boolean;
}

export function Figures({ figures }: { figures: Figure[] }) {
  const most = Math.max(...figures.map((figure) => figure.value), 1);
  const width = (value: number) => ({ width: `${(value / most) * 100}%` });
  return (
    <dl className="grid grid-cols-2 gap-x-5 gap-y-4 sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none">
      {figures.map(({ label, value, text, over = 0, isMain = false }) => (
        <div key={label}>
          <dt className="text-xs text-ink-soft">{label}</dt>
          <dd>
            <span className="text-lg font-medium tabular-nums">{text}</span>
            <span aria-hidden="true" className="mt-1 flex h-2 gap-0.5 border-l border-rule-strong">
              {/* Drawn even at zero, so the bar grows when a delivery is recorded. */}
              <span className={`transition-[width] duration-700 ${isMain ? "bg-accent" : "bg-rule-strong"} ${over ? "" : "rounded-r-sm"}`} style={width(value - over)} />
              {over > 0 && <span className="rounded-r-sm bg-held" style={width(over)} />}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
