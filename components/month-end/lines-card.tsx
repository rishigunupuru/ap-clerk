/** What the journal entry is based on: every item received, how its amount was worked out, and why its invoice isn't approved yet. */
import Link from "next/link";
import { Card, CardHeader } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { Row, Table, Td, Th } from "@/components/ui/table";
import { Words } from "@/components/words";
import { count, shortName } from "@/lib/client/format";
import type { MonthEndView } from "@/lib/views";

const LINK = "font-medium text-accent underline-offset-3 hover:underline";

export function LinesCard({ view: { rows, total } }: { view: MonthEndView }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader title="What the entry is based on" note="Every amount is the quantity received times the price on the order" end={count(rows.length, "line")} />
      <Table label="What the entry is based on" head={<><Th>Order</Th><Th>What was received</Th><Th>Evidence</Th><Th>Why it isn&apos;t approved yet</Th><Th number>Amount</Th></>}
        foot={<><Td colSpan={4}>Total before tax</Td><Td number><Money paise={total} /></Td></>}>
        {rows.map((row) => (
          <Row key={`${row.poNumber} ${row.what}`}>
            <Td className="xl:whitespace-nowrap">
              <Link href={`/orders/${row.poNumber}`} className={`${LINK} whitespace-nowrap`}>{row.poNumber}</Link>
              <span className="block text-xs text-ink-faint">{shortName(row.vendorName)}</span>
            </Td>
            <Td wide className="max-md:order-1">
              {row.what}
              <span className="block text-xs text-ink-faint">{row.calculation.replace(" x ", " × ")}</span>
            </Td>
            <Td wide className="max-md:order-1 max-md:text-xs max-md:text-ink-faint lg:whitespace-nowrap">{row.evidence}</Td>
            <Td wide className="text-ink-soft max-md:order-2">
              <Words>{row.why}</Words>
              {row.runId && <> <Link href={`/runs/${row.runId}`} className={`${LINK} whitespace-nowrap`}>Open the invoice</Link></>}
            </Td>
            <Td number className="font-medium"><Money paise={row.amount} /></Td>
          </Row>
        ))}
      </Table>
    </Card>
  );
}
