/** An amount in rupees, with digits of equal width so columns line up. */
import { formatRupees } from "@/lib/money";

export function Money({ paise, className = "" }: { paise: number | null; className?: string }) {
  if (paise === null) return <span className="text-ink-faint">Not known</span>;
  return <span className={`whitespace-nowrap tabular-nums ${className}`}>{formatRupees(paise)}</span>;
}
