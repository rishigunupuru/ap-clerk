/** The suggested journal entry: one debit per account, and one credit for goods and one for services. */
import { Card, CardHeader } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { Row, Table, Td, Th } from "@/components/ui/table";
import { count } from "@/lib/client/format";
import { monthName } from "@/lib/rules/words";
import type { MonthEndView } from "@/lib/views";

export function JournalCard({ view: { rows, debits, credits, total, period } }: { view: MonthEndView }) {
  const linesOf = (account: string) => rows.filter((row) => row.debitAccount === account || row.creditAccount === account).length;
  return (
    <Card className="overflow-hidden">
      <CardHeader title="Suggested journal entry" note={`Goods and work received in ${monthName(period)}, not on an approved invoice yet`} end="Debits equal credits" />
      <Table label="Suggested journal entry" head={<><Th>Account</Th><Th>Based on</Th><Th number>Debit</Th><Th number>Credit</Th></>}
        foot={<>
          <Td colSpan={2} className="max-md:col-span-2">Total</Td>
          <Td number wide label="Debit"><Money paise={total} /></Td>
          <Td number wide label="Credit"><Money paise={total} /></Td>
        </>}>
        {debits.map(({ account, amount }) => (
          <Row key={account}>
            <Td className="font-medium">{account}</Td>
            <Td className="text-ink-soft max-md:order-1 max-md:col-span-2">{count(linesOf(account), "line")} below</Td>
            <Td number label="Debit" className="font-medium"><Money paise={amount} /></Td>
            <Td className="max-md:hidden!" />
          </Row>
        ))}
        {credits.map(({ account, amount }) => (
          <Row key={account}>
            <Td className="font-medium md:pl-10!">{account}</Td>
            <Td className="text-ink-soft max-md:order-1 max-md:col-span-2">{count(linesOf(account), "line")} below</Td>
            <Td className="max-md:hidden!" />
            <Td number label="Credit" className="font-medium"><Money paise={amount} /></Td>
          </Row>
        ))}
      </Table>
    </Card>
  );
}
