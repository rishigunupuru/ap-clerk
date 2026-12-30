/** Three small charts: why money is held, how invoices ended, and how long each one took. */
import type { ReactNode } from "react";
import { BarList } from "@/components/ui/bar-list";
import { Card } from "@/components/ui/card";
import { ColumnChart } from "@/components/ui/column-chart";
import { Skeleton } from "@/components/ui/skeleton";
import { StackedBar } from "@/components/ui/stacked-bar";
import { STATUS } from "@/components/ui/status-pill";
import { count, formatSeconds } from "@/lib/client/format";
import { formatRupees } from "@/lib/money";
import type { DashboardView } from "@/lib/views";

export function Charts({ view }: { view: DashboardView | null }) {
  const decided = view?.approvedWithoutHelp.of ?? 0;
  const typical = view?.timeToDecision.typicalSeconds ?? null;
  return (
    <>
      <ChartCard title="Money held by reason" isLoading={!view} empty={view?.held.count === 0 && "No money is on hold."}>
        {view && <BarList items={view.heldByReason.map(({ rule, reason, amount, invoiceNumbers }) => (
          { key: rule, label: reason, value: amount, text: formatRupees(amount), note: invoiceNumbers.join(", ") }))} />}
      </ChartCard>
      <ChartCard title="Invoices by outcome" end={decided > 0 && count(decided, "invoice")} isLoading={!view} empty={decided === 0 && "No invoice has been decided yet."}>
        {view && <StackedBar parts={view.byOutcome.map((one) => (
          { key: one.outcome, label: STATUS[one.outcome].word, tone: STATUS[one.outcome].tone, count: one.count, text: formatRupees(one.amount) }))} />}
      </ChartCard>
      <ChartCard title="Time to decision" end={typical !== null && `Typical ${formatSeconds(typical * 1000)}`} isLoading={!view} empty={typical === null && "No invoice has been decided yet."}>
        {view && <ColumnChart caption="Seconds, one column per invoice" format={(seconds) => `${seconds.toFixed(1)} s`}
          columns={view.timeToDecision.invoices.map(({ runId, invoiceNumber, seconds }) => ({ key: runId, label: invoiceNumber ?? "No number", value: seconds }))} />}
      </ChartCard>
    </>
  );
}

interface ChartCardProps {
  title: string;
  end?: ReactNode;
  isLoading: boolean;
  /** Said instead of the chart when there is nothing to draw. */
  empty: string | false;
  children: ReactNode;
}

function ChartCard({ title, end, isLoading, empty, children }: ChartCardProps) {
  return (
    <Card>
      <div className="flex justify-between gap-2 px-4 py-3">
        <h2 className="font-semibold">{title}</h2>
        {end && <p className="text-xs/5 whitespace-nowrap text-ink-faint">{end}</p>}
      </div>
      <div className="flow-root min-h-36 px-4 pb-4">
        {isLoading ? <div className="grid gap-5 pt-1">{["w-full", "w-4/5", "w-3/5", "w-2/5"].map((width) => <Skeleton key={width} className={width} />)}</div>
          : empty ? <p className="text-ink-soft">{empty}</p> : children}
      </div>
    </Card>
  );
}
