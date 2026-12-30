/** How a whole splits into statuses: one thin bar, and a list with the exact numbers. */
import { TONES, type Tone } from "./tones";

export interface StackedPart {
  key: string;
  label: string;
  tone: Tone;
  count: number;
  /** A second number for the list, e.g. "₹8,76,360". */
  text?: string;
}

export function StackedBar({ parts }: { parts: StackedPart[] }) {
  return (
    <div>
      <div aria-hidden="true" className="mt-1 mb-3.5 flex h-2 gap-0.5 overflow-hidden rounded">
        {parts.filter(({ count }) => count > 0).map(({ key, count, tone }) => <span key={key} style={{ flexGrow: count }} className={`min-w-2 ${TONES[tone].dot}`} />)}
      </div>
      <ul className="grid gap-1.5 text-xs leading-5 text-ink-soft">
        {parts.map(({ key, label, tone, count, text }) => (
          <li key={key} className="grid grid-cols-[0.5rem_1fr_auto_4.75rem] items-center gap-2 tabular-nums">
            <span aria-hidden="true" className={`size-2 rounded-xs ${TONES[tone].dot}`} />
            {label}
            <span className="text-ink-faint">{count}</span>
            <span className="text-right font-medium whitespace-nowrap text-ink">{text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
