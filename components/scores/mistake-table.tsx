/** Every value read wrongly, with the ones our checks missed first. Nobody has to take a percentage on trust. */
import { Icon } from "@/components/icons";
import { Row, Table, Td, Th } from "@/components/ui/table";
import { count, formatDate } from "@/lib/client/format";
import type { InvoiceScore } from "@/lib/client/scores";
import { formatRupees } from "@/lib/money";

export function MistakeTable({ invoices }: { invoices: InvoiceScore[] }) {
  const missedFirst = invoices.toSorted((a, b) => Number(a.stopped) - Number(b.stopped));
  return (
    <Table label="Every mistake" head={<><Th>Invoice</Th><Th>Read wrongly</Th><Th>On the page</Th><Th>Claude read</Th><Th>Our checks</Th></>}>
      {missedFirst.flatMap((one) => [
        ...one.wrong.map(({ field, truth, read }) => <Mistake key={`${one.id} ${field}`} one={one} what={field} truth={inWords(truth)} read={inWords(read)} />),
        ...(one.wrongLines > 0 ? [<Mistake key={`${one.id} lines`} one={one} what="invoice lines" truth={count(one.lines, "line")} read={`${one.lines - one.wrongLines} right`} />] : []),
      ])}
    </Table>
  );
}

function Mistake({ one, what, truth, read }: { one: InvoiceScore; what: string; truth: string; read: string }) {
  return (
    <Row>
      <Td><span className="font-medium">{one.id}</span><span className="block text-xs text-ink-faint">{sentence(one.layout)}, {one.level}{one.attack && ", planted note"}</span></Td>
      <Td className="text-right md:text-left">{sentence(what)}</Td>
      <Td wide label="On the page" className="break-words tabular-nums">{truth}</Td>
      <Td wide label="Claude read" className="font-medium break-words tabular-nums">{read}</Td>
      <Td wide>
        <span className={`flex gap-1.5 font-medium ${one.stopped ? "text-approved" : "text-blocked"}`}><Icon name={one.stopped ? "check-circle" : "cross-circle"} className="mt-0.5" />{one.stopped ? "Caught" : "Missed"}</span>
        {one.stopped && <span className="block text-xs text-ink-faint">{sentence(one.why)}</span>}
      </Td>
    </Row>
  );
}

const sentence = (words: string) => words[0].toUpperCase() + words.slice(1);

function inWords(value: string | number | null): string {
  if (value === null) return "Nothing";
  if (typeof value === "number") return formatRupees(value);
  return /^\d{4}-\d\d-\d\d$/.test(value) ? formatDate(value) : value;
}
