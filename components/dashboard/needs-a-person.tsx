/** The invoices waiting for someone, biggest amount first. */
import Link from "next/link";
import { Icon } from "@/components/icons";
import { Money } from "@/components/money";
import { Panel } from "@/components/panel";
import { Status, statusOf } from "@/components/status";
import { Words } from "@/components/words";
import { count } from "@/lib/client/format";
import type { RunListItem } from "@/lib/views";

export function NeedsAPerson({ runs }: { runs: RunListItem[] }) {
  const biggestFirst = runs.toSorted((a, b) => (b.total ?? 0) - (a.total ?? 0));
  return (
    <Panel title="Needs a person now" aside={runs.length > 0 && `${count(runs.length, "invoice")}, biggest first`}>
      {runs.length === 0 && <p className="text-ink-soft">Nothing is waiting. Every invoice has been decided.</p>}
      <ul className="divide-y divide-rule border-rule not-empty:border-y">
        {biggestFirst.map((run) => (
          <li key={run.id}>
            {/* On a phone: name and amount, then the sentence, then status and person. On a wide screen: four columns. */}
            <Link href={`/runs/${run.id}`} className="group grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 py-3.5 text-sm md:grid-cols-[7.5rem_1fr_12rem_7rem]">
              <span className="font-medium text-accent underline-offset-4 group-hover:underline md:col-start-2">{run.invoiceNumber ?? "No number"}, {run.vendorName ?? "supplier not known"}</span>
              <span className="text-right font-medium md:col-start-4"><Money paise={run.total} /></span>
              <span className="col-span-2 text-ink-soft md:col-span-1 md:col-start-2 md:row-start-2"><Words>{run.sentence}</Words></span>
              <span className="md:col-start-1 md:row-span-2 md:row-start-1"><Status kind={statusOf(run.state, run.outcome)} /></span>
              <span className="flex items-center gap-1.5 text-ink-soft md:col-start-3 md:row-start-1">
                {run.waitingFor && <><Icon name="person" /><span><span className="sr-only">Waiting for </span>{run.waitingFor.name}, {run.waitingFor.title}</span></>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
