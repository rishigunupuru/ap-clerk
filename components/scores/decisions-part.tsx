/** Part 2 of the scores: whether our own test cases end with the outcome they should. */
import { More, Panel } from "@/components/panel";
import { STATUS, Status } from "@/components/status";
import { Table, Td, Th } from "@/components/table";
import type { DecisionScores } from "@/lib/client/scores";
import { SCENARIOS } from "@/lib/demo/scenarios";

export function DecisionsPart({ scores }: { scores: DecisionScores | null }) {
  const passed = scores?.cases.filter((one) => one.passed).length;
  return (
    <Panel title="Decisions on our own cases" aside={scores ? `${passed} of ${scores.cases.length} right` : "Not measured yet"}>
      <p className="mb-4 max-w-[72ch] text-ink-soft">
        Does an invoice end with the right outcome, for the right reason? We wrote these cases ourselves, so they show that the rules do what we intended. They don&apos;t show how the app does on invoices nobody planned for.
      </p>
      {scores ? <CaseTable scores={scores} /> : (
        <>
          <div className="border-y border-rule py-5">
            <p className="max-w-[72ch]">{SCENARIOS.length} cases are written, each with the outcome it must have. They haven&apos;t been run and recorded for this page yet.</p>
          </div>
          <More summary={`See the ${SCENARIOS.length} cases`}>
            <ul className="grid gap-x-10 border-t border-rule text-sm md:grid-cols-2">
              {SCENARIOS.map((scenario) => <li key={scenario.id} className="border-b border-rule py-2">{scenario.title}</li>)}
            </ul>
          </More>
        </>
      )}
    </Panel>
  );
}

function CaseTable({ scores }: { scores: DecisionScores }) {
  const wrongFirst = scores.cases.toSorted((a, b) => Number(a.passed) - Number(b.passed));
  return (
    <Table label="Decisions on our own cases">
      <thead><tr><Th>Case</Th><Th className="hidden sm:table-cell">Should be</Th><Th>Was</Th></tr></thead>
      <tbody>
        {wrongFirst.map((one) => (
          <tr key={one.id}>
            <Td>
              {one.title}
              {!one.passed && <span className="block font-medium">{one.got === one.expected ? "Right outcome, but for the wrong reason" : `Wrong. It should be: ${STATUS[one.expected].word}`}</span>}
            </Td>
            <Td className="hidden sm:table-cell"><Status kind={one.expected} /></Td>
            <Td><Status kind={one.got ?? "could_not_finish"} /></Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
