/** Invoices with their outcome before and after something: a delivery, or a new policy. */
import Link from "next/link";
import { Icon } from "./icons";
import { Money } from "./money";
import { Status } from "./status";
import { Words } from "./words";
import type { Outcome, Paise } from "@/lib/types";

export interface BeforeAfterRow {
  runId: string;
  invoiceNumber: string | null;
  vendorName?: string | null;
  total: Paise | null;
  before: Outcome;
  after: Outcome;
  sentence: string;
}

export function BeforeAfter({ rows }: { rows: BeforeAfterRow[] }) {
  return (
    <ul className="divide-y divide-rule border-y border-rule">
      {rows.map((row) => (
        <li key={row.runId} className="py-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 sm:flex-nowrap">
            <p className="flex min-w-0 flex-wrap gap-x-3">
              <Link href={`/runs/${row.runId}`} className="font-medium text-accent underline underline-offset-4">{row.invoiceNumber ?? "No number"}</Link>
              {row.vendorName && <span>{row.vendorName}</span>}
              <Money paise={row.total} />
            </p>
            <p className="flex shrink-0 items-center gap-1.5">
              {row.before === row.after ? "Stays" : <><Status kind={row.before} /><Icon name="chevron-right" size={14} className="text-ink-faint" /><span className="sr-only">becomes</span></>}
              <Status kind={row.after} />
            </p>
          </div>
          <p className="mt-1.5 text-ink-soft"><Words>{row.sentence}</Words></p>
        </li>
      ))}
    </ul>
  );
}
