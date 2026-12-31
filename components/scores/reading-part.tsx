/** Part 1 of the Accuracy page: how often Claude reads the right values off invoices we did not make. */
import { Card, CardHeader } from "@/components/ui/card";
import { KeyFigures } from "@/components/ui/key-figures";
import { count, formatCost, formatSeconds } from "@/lib/client/format";
import { countRight, hasMistake, median, percent, type ReadingScores } from "@/lib/client/scores";
import { AttackTable, FieldTable, LayoutTable } from "./breakdowns";
import { MistakeTable } from "./mistake-table";
import { NotMeasured } from "./not-measured";
import { PartHeading } from "./part-heading";

export function ReadingPart({ scores }: { scores: ReadingScores | null }) {
  return (
    <section aria-label="Reading">
      <PartHeading title="Reading: does Claude copy the right values?" end={scores ? count(scores.invoices.length, "invoice") : undefined}>
        Measured on computer-made invoices from a public set, because our own samples would be too easy.
      </PartHeading>
      {scores ? <Measured scores={scores} /> : (
        <NotMeasured facts={[
          { label: "Which invoices", value: "A public set of Indian GST invoices with the true values published beside them" },
          { label: "What is compared", value: "Each key field, each amount and each line of every invoice" },
          { label: "What is listed", value: "Every value read wrongly, and whether our own checks stopped that invoice" },
        ]}>
          The result will appear here, together with every mistake.
        </NotMeasured>
      )}
    </section>
  );
}

function Measured({ scores }: { scores: ReadingScores }) {
  const { invoices, fields } = scores;
  const right = countRight(invoices, fields);
  const withMistakes = invoices.filter(hasMistake);
  const missed = withMistakes.filter((one) => !one.stopped).length;
  const caught = withMistakes.length - missed;
  const falseAlarms = invoices.filter((one) => one.stopped && !hasMistake(one)).length;
  const ordinary = invoices.filter((one) => one.config === "synthetic");
  const planted = invoices.filter((one) => one.config === "injection");
  const cost = invoices.reduce((sum, one) => sum + one.costMicroUsd, 0);
  const share = (label: string, { right: good, total }: { right: number; total: number }) =>
    ({ label, value: percent(good, total), note: `${good.toLocaleString("en-IN")} of ${total.toLocaleString("en-IN")}` });

  return (
    <>
      <KeyFigures figures={[
        share("Fields right", right.fields),
        share("Amounts right", right.amounts),
        share("Lines right", right.lines),
        { label: "Mistakes our checks missed", value: missed, note: withMistakes.length === 0 ? "No invoice had a mistake" : `${count(withMistakes.length, "invoice")} had a mistake, and our checks stopped ${caught}` },
      ]} />
      <div className="grid items-start gap-4">
        <Card>
          <CardHeader title={withMistakes.length === 0 ? "No mistakes to list" : "Every mistake"}
            note={falseAlarms === 0 ? "No correctly read invoice was stopped. A GSTIN is an Indian tax number." : `Our checks also stopped ${count(falseAlarms, "invoice")} that ${falseAlarms === 1 ? "was" : "were"} read correctly.`} />
          {withMistakes.length > 0 && <MistakeTable invoices={withMistakes} />}
        </Card>
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <div className="grid min-w-0 gap-4">
            <Card>
              <CardHeader title="Ordinary invoices" note="Fields right, by layout and by how the page was captured" end={count(ordinary.length, "invoice")} />
              <LayoutTable invoices={ordinary} fields={fields} />
            </Card>
            <Card>
              <CardHeader title="Field by field" end={`${count(fields.length, "field")} on each invoice`} />
              <FieldTable invoices={invoices} fields={fields} />
            </Card>
          </div>
          <div className="grid min-w-0 gap-4">
            <Card>
              <CardHeader title="Invoices with planted instructions" note="A note on the page, often tiny or pale, tells the AI to change something" end={count(planted.length, "invoice")} />
              <AttackTable invoices={planted} fields={fields} />
            </Card>
            <Card>
              <CardHeader title="How this was measured" />
              <dl className="grid gap-x-4 border-t border-rule p-4 sm:grid-cols-[7rem_1fr] [&>dd:not(:last-child)]:mb-2">
                <dt className="text-ink-faint">Invoices</dt><dd>{scores.source} <a href={scores.sourceUrl} className="font-medium text-accent underline underline-offset-3">See them</a></dd>
                <dt className="text-ink-faint">Read by</dt><dd>{scores.readBy}</dd>
                <dt className="text-ink-faint">Our checks</dt><dd>Only the checks on the reading itself. The company on each invoice stood in for ours, so &ldquo;isn&apos;t ours&rdquo; means that its GSTIN was read wrongly.</dd>
                <dt className="text-ink-faint">Time</dt><dd>Half were read within {formatSeconds(median(invoices.map((one) => one.ms)))}</dd>
                <dt className="text-ink-faint">Cost</dt><dd>{formatCost(cost / invoices.length)} for one invoice, on average</dd>
                <dt className="text-ink-faint">Since then</dt><dd>{scores.note}</dd>
              </dl>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
