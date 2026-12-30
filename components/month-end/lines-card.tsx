/** What the journal entry is based on: every item received, how its amount was worked out, and why its invoice isn't approved yet. */
import Link from "next/link";
import { Fragment } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { Row, Table, Td, Th } from "@/components/ui/table";
import { Words } from "@/components/words";
import { count, shortName } from "@/lib/client/format";
import type { MonthEndView } from "@/lib/views";

/** The padding makes a link easier to tap. The negative margin keeps the lines of text where they are. */
const LINK = "-my-1.5 inline-block py-1.5 font-medium whitespace-nowrap text-accent underline-offset-3 hover:underline";

export function LinesCard({ view: { rows, total } }: { view: MonthEndView }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader title="What the entry is based on" note="Goods at the price on the order, services at the amount the buyer confirmed" end={count(rows.length, "line")} />
      <Table label="What the entry is based on" head={<><Th>Order</Th><Th>What was received</Th><Th>Evidence</Th><Th>Why it isn&apos;t approved yet</Th><Th number>Amount</Th></>}
        foot={<><Td colSpan={4}>Total before tax</Td><Td number><Money paise={total} /></Td></>}>
        {rows.map((row) => (
          <Row key={`${row.poNumber} ${row.what}`}>
            <Td className="md:whitespace-nowrap">
              <Link href={`/orders/${row.poNumber}`} className={LINK}>{row.poNumber}</Link>
              <span className="block text-xs text-ink-faint">{shortName(row.vendorName)}</span>
            </Td>
            <Td wide className="max-md:order-1">
              {row.what}
              <span className="block text-xs text-ink-faint">{row.calculation.replace(" x ", " × ")}</span>
            </Td>
            <Td wide className="max-md:order-1 max-md:text-xs max-md:text-ink-faint xl:whitespace-nowrap">
              {/* "GRN-3004, 22 Dec 2026": the date stays in one piece on a narrow screen. */}
              {row.evidence.split(", ").map((part, i) => <Fragment key={part}>{i > 0 && ", "}<span className="whitespace-nowrap">{part}</span></Fragment>)}
            </Td>
            <Td wide className="text-ink-soft max-md:order-2">
              <Words>{row.why}</Words>
              {row.runId && <> <Link href={`/runs/${row.runId}`} className={LINK}>Open the invoice</Link></>}
            </Td>
            <Td number className="font-medium"><Money paise={row.amount} /></Td>
          </Row>
        ))}
      </Table>
    </Card>
  );
}
