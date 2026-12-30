/** Other invoices that moved because of what was just done here. */
import Link from "next/link";
import { Icon } from "@/components/icons";
import { Money } from "@/components/money";
import { Status } from "@/components/status";
import { count } from "@/lib/client/format";
import type { ChangedRun } from "@/lib/views";

export function AlsoChanged({ runs }: { runs: ChangedRun[] }) {
  if (runs.length === 0) return null;
  return (
    <section role="status" className="rounded bg-accent-wash px-4 py-3">
      <h2 className="text-sm font-semibold">{count(runs.length, "other invoice")} also changed</h2>
      <ul className="mt-1 divide-y divide-rule">
        {runs.map((run) => (
          <li key={run.runId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
            <Link href={`/runs/${run.runId}`} className="font-medium text-accent underline underline-offset-4">{run.invoiceNumber ?? "No number"}</Link>
            <Money paise={run.total} />
            {run.before && <Status kind={run.before} />}
            {run.before && <Icon name="chevron-right" size={14} className="text-ink-faint" />}
            <Status kind={run.after} />
            <span className="text-ink-soft">{run.sentence}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
