/** An amount in rupees with digits that line up in columns. */
import { formatRupees } from "@/lib/money";

export function Money({ paise, className = "" }: { paise: number | null; className?: string }) {
  if (paise === null) return <span className="text-ink-faint">Not known</span>;
  return <span className={`tabular-nums whitespace-nowrap ${className}`}>{formatRupees(paise)}</span>;
}
