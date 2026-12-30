/** Part 2 of the Accuracy page: whether our own test cases end with the outcome they should. */
import { Icon } from "@/components/icons";
import { Card, CardHeader } from "@/components/ui/card";
import { KeyFigures } from "@/components/ui/key-figures";
import { StatusPill } from "@/components/ui/status-pill";
import { Row, Table, Td, Th } from "@/components/ui/table";
import { count } from "@/lib/client/format";
import type { DecisionScores } from "@/lib/client/scores";
import { SCENARIOS } from "@/lib/demo/scenarios";
import { NotMeasured } from "./not-measured";
import { PartHeading } from "./part-heading";

type Case = DecisionScores["cases"][number];
const isRight = (one: Case) => one.results.every((result) => result.right);

export function DecisionsPart({ scores }: { scores: DecisionScores | null }) {
  return (
    <section aria-label="Decisions">
      <PartHeading title="Decisions: do the rules give the right outcome?" end={scores ? count(scores.cases.length, "case") : undefined}>
        Measured on cases we wrote ourselves. They show that the rules do what we intended, not how the app does on a problem nobody thought of.
      </PartHeading>
      {scores ? <Measured cases={scores.cases} /> : (
        <>
          <NotMeasured facts={[
            { label: "Which cases", value: `${SCENARIOS.length} written cases, each with the outcome it must have` },
            { label: "What is compared", value: "The outcome and the main reason, after every step of a case" },
            { label: "What matters most", value: "Wrong approvals: an invoice approved when it should have been stopped" },
          ]}>
            The cases are written, but their results haven&apos;t been recorded for this page.
          </NotMeasured>
          <CaseList title={`See the ${SCENARIOS.length} cases`}>
            <ul className="border-t border-rule px-4 py-2 md:columns-2 md:gap-x-8">
              {SCENARIOS.map(({ id, title }) => <li key={id} className="flex break-inside-avoid gap-2 py-1"><Icon name="dash" size={14} className="mt-[3px] text-ink-ghost" />{title}</li>)}
            </ul>
          </CaseList>
        </>
      )}
    </section>
  );
}

function Measured({ cases }: { cases: Case[] }) {
  const results = cases.flatMap((one) => one.results);
  const right = results.filter((result) => result.right).length;
  const wrongApprovals = results.filter(({ expected, got }) => got === "approved" && expected !== "approved").length;
  const failed = cases.filter((one) => !isRight(one));
  return (
    <>
      <KeyFigures figures={[
        { label: "Cases right", value: cases.length - failed.length, unit: `of ${cases.length}`, note: "Every step of the case ended as it should" },
        { label: "Outcomes right", value: right, unit: `of ${results.length}`, note: "Some cases check several invoices, or the same one twice" },
        { label: "Wrong approvals", value: wrongApprovals, note: "Approved when it should have been stopped" },
      ]} />
      {failed.length > 0 && (
        <Card className="mb-4">
          <CardHeader title="Every miss" />
          <Table label="Every miss" head={<><Th>Case</Th><Th>Invoice</Th><Th>Should be</Th><Th>Was</Th></>}>
            {failed.flatMap((one) => one.results.filter((result) => !result.right).map(({ invoice, expected, got }, i) => (
              <Row key={`${one.id} ${i}`}>
                <Td wide className="font-medium">{one.title}</Td>
                <Td wide className="text-ink-soft">{invoice}</Td>
                <Td label="Should be"><StatusPill kind={expected} /></Td>
                <Td label="Was"><StatusPill kind={got ?? "could_not_finish"} />{got === expected && <span className="block text-xs text-ink-faint">For the wrong reason</span>}</Td>
              </Row>
            )))}
          </Table>
        </Card>
      )}
      <CaseList title={`See all ${cases.length} cases`}>
        <Table label="All cases" head={<><Th>Case</Th><Th number>Outcomes right</Th><Th>Result</Th></>}>
          {cases.map((one) => (
            <Row key={one.id}>
              <Td wide className="font-medium">{one.title}</Td>
              <Td number label="Outcomes right" className="text-left md:text-right">{one.results.filter((result) => result.right).length} of {one.results.length}</Td>
              <Td className={`font-medium ${isRight(one) ? "text-approved" : "text-blocked"}`}><span className="flex gap-1.5"><Icon name={isRight(one) ? "check-circle" : "cross-circle"} className="mt-0.5" />{isRight(one) ? "Right" : "Wrong"}</span></Td>
            </Row>
          ))}
        </Table>
      </CaseList>
    </>
  );
}

/** Closed at first, because the list is long. */
function CaseList({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group mt-4 rounded-lg border border-rule bg-sheet">
      <summary className="flex min-h-11 items-center gap-2 rounded-lg px-4 py-2.5 font-medium hover:bg-sunken">
        <Icon name="chevron-right" className="text-ink-soft group-open:rotate-90" />{title}
      </summary>
      {children}
    </details>
  );
}
