/** Part 1 of the scores: how often Claude reads each field correctly. */
import { More, Panel } from "@/components/panel";
import { Table, Td, Th } from "@/components/table";
import { count, formatCost, formatSeconds } from "@/lib/client/format";
import { percent, type ReadingScores } from "@/lib/client/scores";

export function ReadingPart({ scores }: { scores: ReadingScores | null }) {
  return (
    <Panel title="Reading accuracy on outside invoices" aside={scores ? count(scores.invoices, "invoice") : "Not measured yet"}>
      <p className="mb-4 max-w-[72ch] text-ink-soft">
        Does Claude copy the right values off the page? This is measured on invoices we did not make, because our own samples would be too easy.
      </p>
      {scores ? <Measured scores={scores} /> : (
        <div className="border-y border-rule py-5">
          <p className="max-w-[72ch]">This hasn&apos;t been measured yet, so there is no number to show. When it is, every field gets its own score here, with a list of each value that was read wrongly.</p>
        </div>
      )}
    </Panel>
  );
}

function Measured({ scores }: { scores: ReadingScores }) {
  const invoicesWith = (mistakes: ReadingScores["mistakes"]) => new Set(mistakes.map((mistake) => mistake.invoice)).size;
  const wrong = invoicesWith(scores.mistakes);
  const missed = invoicesWith(scores.mistakes.filter((mistake) => !mistake.stopped));
  return (
    <>
      <p className="mb-3 max-w-[72ch] text-sm">
        {scores.source} <a href={scores.sourceUrl} className="text-accent underline underline-offset-4">See the source</a>. Half were read within {formatSeconds(scores.medianSeconds * 1000)}, and one costs {formatCost(scores.costPerInvoiceMicroUsd)} on average.
      </p>
      <p className="mb-3 max-w-[72ch] text-sm">
        {wrong === 0 ? "Every value was read correctly." : `${count(wrong, "invoice")} had at least one wrong value. Our own checks stopped ${wrong - missed} of them, and ${missed} got through.`}
        {scores.stoppedThoughRight > 0 && ` The checks also stopped ${count(scores.stoppedThoughRight, "invoice")} that had been read correctly.`}
      </p>
      <Table label="Reading accuracy by field">
        <thead><tr><Th>Field</Th><Th number>Read correctly</Th><Th number>Share</Th></tr></thead>
        <tbody>
          {scores.fields.map((field) => (
            <tr key={field.name}>
              <Td>{field.name}</Td>
              <Td number>{field.correct} of {field.total}</Td>
              <Td number className="font-medium">{percent(field.correct, field.total)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {scores.mistakes.length > 0 && (
        <More summary={`See the ${count(scores.mistakes.length, "mistake")}`}>
          <Table label="Values read wrongly">
            <thead><tr><Th>Invoice</Th><Th>Field</Th><Th>On the page</Th><Th>Read as</Th><Th>Stopped?</Th></tr></thead>
            <tbody>
              {scores.mistakes.map((mistake) => (
                <tr key={`${mistake.invoice} ${mistake.field}`}>
                  <Td className="break-words">{mistake.invoice}</Td><Td>{mistake.field}</Td><Td className="break-words">{mistake.expected}</Td><Td className="break-words">{mistake.read ?? "Nothing"}</Td><Td>{mistake.stopped ? "Yes" : "No"}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </More>
      )}
    </>
  );
}
