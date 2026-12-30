/** One wide bar split into named parts, with its name on the left. Put several under each other to compare them. */
import type { CSSProperties } from "react";
import { TONES, type Tone } from "./tones";

export interface BarPart {
  key: string;
  label: string;
  /** Written at the right end of the part. On phones it goes under the label of a tall bar. */
  text?: string;
  value: number;
  /** Leave out for a plain grey part. */
  tone?: Tone;
}

interface BarRowProps {
  name: string;
  note?: string;
  parts: BarPart[];
  /** What the full width stands for. Use the same total in rows that are compared. */
  total: number;
  /** For the two or three bars that carry the story of a page. */
  tall?: boolean;
  /** Words for a bar without any parts, e.g. "None yet". */
  empty?: string;
}

export function BarRow({ name, note, parts, total, tall = false, empty }: BarRowProps) {
  const filled = parts.filter(({ value }) => value > 0);
  // Words that don't fit in a short last part go beside it, if there is room.
  const last = filled.at(-1);
  const free = total - filled.reduce((sum, { value }) => sum + value, 0);
  const beside = last && last.value < total * (tall ? 0.35 : 0.15) && free > total * 0.35 ? last : null;
  return (
    <div className="grid items-center gap-x-4 gap-y-1.5 grid-cols-[minmax(0,1fr)] sm:grid-cols-[6.5rem_minmax(0,1fr)]">
      <p className="max-sm:flex max-sm:items-baseline max-sm:gap-2">
        <span className="block font-medium">{name}</span>
        {note && <span className="block text-xs text-ink-faint">{note}</span>}
      </p>
      <div className={`flex gap-0.5 ${tall ? "h-10 max-sm:h-12" : "h-7"}`}>
        {filled.length === 0 && empty && (
          <span className="flex flex-1 items-center rounded border border-dashed border-rule-strong px-2 text-xs text-ink-faint">{empty}</span>
        )}
        {filled.map(({ key, label, text, value, tone }) => (
          <span key={key} title={text ? `${label}, ${text}` : label} style={{ "--share": `${(value / total) * 100}%` } as CSSProperties}
            className={`flex w-(--share) min-w-0 gap-x-2 overflow-hidden rounded px-2 whitespace-nowrap transition-[width] duration-500 max-sm:px-1.5 ${tall ? "justify-between starting:w-0 max-sm:flex-col max-sm:justify-center max-sm:text-xs sm:items-center" : "items-center text-xs"} ${tone ? TONES[tone].fill : "bg-rejected-fill text-ink"}`}>
            {key !== beside?.key && <IfItFits className="font-medium">{label}</IfItFits>}
            {/* The amount gives way first, so the label stays as long as possible. */}
            {key !== beside?.key && text && <IfItFits className="tabular-nums shrink-9999">{text}</IfItFits>}
          </span>
        ))}
        {beside && (
          <span className="flex min-w-0 items-center gap-x-2 pl-2 text-xs max-sm:flex-col max-sm:items-start max-sm:justify-center">
            <span className="truncate font-medium">{beside.label}</span>
            {beside.text && <span className="truncate text-ink-soft tabular-nums">{beside.text}</span>}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Words in a part that may be narrow: shown whole or not at all, never cut off. The box is one line high.
 * An empty item holds the first line, so words that don't fit wrap to a second line, which is hidden.
 */
function IfItFits({ className, children }: { className: string; children: string }) {
  return (
    <span className={`flex h-[1lh] min-w-0 flex-wrap overflow-hidden before:h-[1lh] ${className}`}><span>{children}</span></span>
  );
}
