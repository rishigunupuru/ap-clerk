/** Every delivery already recorded for this order: who counted it, when, and what was accepted. */
import { Card, CardHeader } from "@/components/ui/card";
import { Row, Table, Td, Th } from "@/components/ui/table";
import { count, formatDate } from "@/lib/client/format";
import { number } from "@/lib/rules/words";
import type { OrderView } from "@/lib/views";
import { amountOf, sum } from "./words";

export function DeliveriesCard({ order: { receipts, lines } }: { order: OrderView }) {
  if (receipts.length === 0) return null;
  return (
    <Card className="overflow-hidden">
      <CardHeader title="Deliveries recorded" end={count(receipts.length, "delivery", "deliveries")} />
      <Table label="Deliveries recorded" head={<><Th>Receipt</Th><Th>Arrived</Th><Th>Challan</Th><Th>Counted by</Th><Th number>Rejected</Th><Th number>Accepted</Th></>}>
        {receipts.map((receipt) => (
          <Row key={receipt.grn}>
            <Td className="font-medium">{receipt.grn}</Td>
            <Td className="max-md:order-2">{formatDate(receipt.receivedOn)}</Td>
            <Td wide label="Challan" className="max-md:order-3">{receipt.challanNo ?? "None"}</Td>
            <Td className="max-md:order-2 max-md:text-right">{receipt.recordedBy}</Td>
            <Td number wide label="Rejected" className="max-md:order-4">{number(sum(receipt.lines.map(({ rejectedQty }) => rejectedQty)))}</Td>
            <Td number className="font-medium max-md:order-1">{amountOf(sum(receipt.lines.map(({ acceptedQty }) => acceptedQty)), lines)}</Td>
          </Row>
        ))}
      </Table>
    </Card>
  );
}
