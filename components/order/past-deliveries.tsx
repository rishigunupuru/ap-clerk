/** The deliveries already recorded for this order. */
import { Panel } from "@/components/panel";
import { formatDate } from "@/lib/client/format";
import { countOf } from "@/lib/rules/words";
import type { OrderView } from "@/lib/views";

export function PastDeliveries({ order }: { order: OrderView }) {
  const lineOf = (lineNo: number) => order.lines.find((line) => line.lineNo === lineNo)!;
  return (
    <Panel title="Deliveries recorded">
      {order.receipts.length === 0 && <p className="text-sm text-ink-soft">None yet.</p>}
      <ul className="divide-y divide-rule border-rule text-sm not-empty:border-y">
        {order.receipts.map((receipt) => (
          <li key={receipt.grn} className="py-3">
            <p className="flex flex-wrap justify-between gap-x-4">
              <span className="font-medium">{receipt.grn}</span>
              <span className="tabular-nums">{receipt.lines.map((line) => countOf(line.acceptedQty, lineOf(line.lineNo))).join(", ")} accepted</span>
            </p>
            <p className="text-ink-soft">
              {formatDate(receipt.receivedOn)}, recorded by {receipt.recordedBy}. {receipt.challanNo ? `Challan ${receipt.challanNo}.` : "No challan number."}
              {receipt.lines.filter((line) => line.rejectedQty > 0).map((line) => ` ${countOf(line.rejectedQty, lineOf(line.lineNo))} rejected.`)}
            </p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
