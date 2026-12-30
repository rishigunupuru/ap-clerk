/** Why invoices stopped: one bar per rule, so the most common reason is easy to see. */
import Link from "next/link";
import { Money } from "@/components/money";
import { Panel } from "@/components/panel";
import { count } from "@/lib/client/format";
import type { DashboardView } from "@/lib/views";

export function WhyStopped({ reasons }: { reasons: DashboardView["whyStopped"] }) {
  if (reasons.length === 0) return null;
  const most = Math.max(...reasons.map((reason) => reason.count));
  return (
    <Panel title="Why invoices stopped" aside="Each invoice is counted once, under its main problem">
      <ul className="space-y-2.5 text-sm">
        {reasons.map((reason) => (
          <li key={reason.rule} className="grid grid-cols-[1fr_auto] items-center gap-x-5 gap-y-1 sm:grid-cols-[14rem_1fr_7rem]">
            <Link href={`/how-it-works#${reason.rule}`} className="underline decoration-rule-strong underline-offset-4 hover:decoration-ink">{reason.name}</Link>
            <span className="order-last col-span-2 flex items-center gap-2 sm:order-none sm:col-span-1">
              <span aria-hidden="true" className="h-3.5 rounded-r-sm bg-accent" style={{ width: `${(reason.count / most) * 85}%` }} />
              <span className="tabular-nums"><span aria-hidden="true">{reason.count}</span><span className="sr-only">{count(reason.count, "invoice")}</span></span>
            </span>
            <span className="text-right"><Money paise={reason.amount} /></span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
