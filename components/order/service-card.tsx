/** A service has nothing to count, so the order is measured in rupees before tax. */
import { BarRow } from "@/components/ui/bar-row";
import { Card, CardHeader } from "@/components/ui/card";
import { STATUS } from "@/components/ui/status-pill";
import { formatRupees } from "@/lib/money";
import type { OrderView, RunDetail } from "@/lib/views";
import { sum } from "./words";

/** `waiting` are the invoices on this order that wait for a person, with their amounts before tax. */
export function ServiceCard({ order, waiting }: { order: OrderView; waiting: RunDetail[] }) {
  const bills = waiting.map(({ id, reading, outcome, decision }) => ({
    key: id, label: reading?.invoiceNumber.value ?? "No number", value: decision?.ledger.taxable ?? 0, text: formatRupees(decision?.ledger.taxable ?? 0),
    tone: STATUS[outcome ?? "running"].tone,
  }));
  const used = order.approvedValue + sum(bills.map(({ value }) => value));
  const left = order.value - used;
  const total = Math.max(order.value, used);

  return (
    <Card>
      <CardHeader title="Order value and what is billed" end={left < 0 ? `${formatRupees(-left)} over the order value` : `${formatRupees(left)} left on the order`} />
      <div className="grid gap-2 px-4 pb-4 max-sm:gap-4">
        <BarRow tall name="Order value" note="Before tax" total={total} parts={[{ key: "value", label: "Ordered", text: formatRupees(order.value), value: order.value }]} />
        <BarRow tall name="Billed" note="Before tax" total={total} empty="No open or approved invoice"
          parts={[{ key: "approved", label: "Approved for payment", text: formatRupees(order.approvedValue), value: order.approvedValue, tone: "approved" }, ...bills]} />
      </div>
    </Card>
  );
}
