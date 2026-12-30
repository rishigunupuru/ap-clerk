/** An order with several items is easier to read as a table than as bars. */
import { Card, CardHeader } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { Row, Table, Td, Th } from "@/components/ui/table";
import { number } from "@/lib/rules/words";
import type { OrderView } from "@/lib/views";
import { stillToCome, sum } from "./words";

export function LinesCard({ order: { lines, value } }: { order: OrderView }) {
  const missing = sum(lines.map(stillToCome));
  return (
    <Card className="overflow-hidden">
      <CardHeader title="Items on this order" end={missing === 0 ? "Everything has arrived" : `${number(missing)} still to come`} />
      <Table label="Items on this order"
        head={<><Th>Item</Th><Th number>Price</Th><Th number>Ordered</Th><Th number>Received</Th><Th number>Approved</Th><Th number>Before tax</Th></>}
        foot={<><Td colSpan={5}>Total</Td><Td number><Money paise={value} /></Td></>}>
        {lines.map((line) => (
          <Row key={line.lineNo}>
            <Td className="font-medium max-md:col-span-2">{line.description}</Td>
            <Td number label="Price" className="max-md:text-left"><Money paise={line.unitPrice} /></Td>
            <Td number label="Ordered" className="max-md:order-2 max-md:text-left">{number(line.qty)}</Td>
            <Td number label="Received" className="max-md:order-3">{number(line.accepted)}</Td>
            <Td number wide label="Approved for payment" className="max-md:order-4">{number(line.billedApproved)}</Td>
            <Td number label="Before tax" className="font-medium max-md:order-1"><Money paise={line.qty * line.unitPrice} /></Td>
          </Row>
        ))}
      </Table>
    </Card>
  );
}
