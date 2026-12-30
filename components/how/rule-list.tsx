/** Every rule, taken from the same list the code uses and grouped by the step that runs it. */
import { PersonName } from "@/components/ui/avatar";
import { StatusPill } from "@/components/ui/status-pill";
import { stepLabel } from "@/components/ui/steps";
import { Row, Table, Td, Th } from "@/components/ui/table";
import { WAITING_STAGES } from "@/lib/client/stages";
import { personFor } from "@/lib/people";
import { HEADLINE_ORDER, ruleInfo } from "@/lib/rules/catalog";
import type { RuleId } from "@/lib/types";

/** `step` is counted from 1. */
export const RULE_GROUPS: { step: number; rules: RuleId[] }[] = [
  { step: 3, rules: ["R1", "R2"] },
  { step: 4, rules: ["R3", "R4", "R5", "R6", "R6s"] },
  { step: 5, rules: ["R7", "R7s", "R8s", "R8", "R9", "R9q", "R10"] },
  { step: 6, rules: ["R11", "R12", "R13"] },
];

export function RuleTable() {
  return (
    <Table label="The rules" head={<><Th className="w-[22%]">Rule</Th><Th>Passes when</Th><Th>If not</Th><Th>Who is asked</Th></>}>
      {RULE_GROUPS.flatMap(({ step, rules }) => [
        <tr key={step} role="row" className="border-b border-rule max-md:block">
          <th role="rowheader" scope="rowgroup" colSpan={4} className="bg-sunken px-4 py-2 text-left font-semibold max-md:block">{stepLabel(WAITING_STAGES, step)}</th>
        </tr>,
        ...rules.map((id) => <Rule key={id} id={id} />),
      ])}
    </Table>
  );
}

function Rule({ id }: { id: RuleId }) {
  const { name, sentence, ifNot, role, secondRole } = ruleInfo(id);
  return (
    <Row id={id} className="target:bg-accent-wash">
      <Td className="font-medium">{name} <span className="ml-0.5 text-xs font-normal whitespace-nowrap text-ink-faint">{id}</span></Td>
      <Td wide className="text-ink-soft max-md:order-1">{sentence}</Td>
      <Td><StatusPill kind={ifNot} /></Td>
      <Td wide className="max-md:order-2">
        <span className="flex flex-wrap gap-x-3 gap-y-1 md:flex-col">
          {ifNot === "blocked" ? <span className="text-ink-soft">No one. It can&apos;t be approved</span> : <PersonName person={personFor(role)} />}
          {secondRole && <span className="inline-flex items-center gap-1.5"><span className="text-xs text-ink-faint">then</span><PersonName person={personFor(secondRole)} /></span>}
          {/* There is nothing to count for a service, so the buyer confirms the work instead. */}
          {id === "R9" && <span className="inline-flex items-center gap-1.5"><PersonName person={personFor("buyer")} /><span className="text-xs whitespace-nowrap text-ink-faint">for services</span></span>}
        </span>
      </Td>
    </Row>
  );
}

/** Which problem a person is asked about first when there are several. */
export function RuleOrder() {
  return (
    <ol className="columns-2 gap-x-8 px-4 pb-4 sm:columns-3 lg:columns-4">
      {HEADLINE_ORDER.map((id, i) => (
        <li key={id} className="flex break-inside-avoid gap-2 py-0.5"><span className="w-4 text-right text-ink-faint tabular-nums">{i + 1}</span>{ruleInfo(id).name}</li>
      ))}
    </ol>
  );
}
