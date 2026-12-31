/** What each person may decide, taken from the same table the server checks before it lets anyone act. */
import { PersonName } from "@/components/ui/avatar";
import { Row, Table, Td, Th } from "@/components/ui/table";
import { PEOPLE } from "@/lib/demo/data";
import { personFor, ROLES_FOR } from "@/lib/people";
import type { ActionType, Role } from "@/lib/types";

/** Recording a delivery has a rule of its own, and everyone may reject, so both are written out below. */
const WORDS: Partial<Record<ActionType, string>> = {
  confirm_po: "Confirm which order an invoice is for",
  correct_field: "Correct a field that was read wrongly",
  not_duplicate: "Say that a possible duplicate is a different invoice",
  replace_earlier: "Replace an earlier copy with a corrected one",
  accept_age: "Accept an old invoice",
  accept_text: "Accept a file with instructions for the AI in it",
  credit_note: "Record a credit note",
  assign_delivery: "Say which invoice a delivery is for",
  confirm_service: "Confirm a month's service",
  raise_po: "Increase a purchase order",
  bank_misprint: "Pay the bank account in our records when the invoice shows another",
  bank_genuine: "Change a supplier's bank account",
  finance_signoff: "Sign off an invoice above the policy's amount",
};

const EXTRA: Partial<Record<Role, { alone?: string; together?: string }>> = {
  receiver: { alone: "Record a delivery. Nobody else can" },
  buyer: { alone: "Accept a small price rise, or a very low price", together: "Accept a large price rise" },
  procurement: { alone: "Reject an invoice from an unknown supplier, or without an open order" },
  tax: { alone: "Reject an invoice with the wrong tax" },
  finance_lead: { alone: "Approve a new policy" },
};

/** The actions that start with this person, either alone or with a second person. */
function mayDo(role: Role, people: 1 | 2): string[] {
  const actions = Object.entries(WORDS) as [ActionType, string][];
  const found = actions.filter(([action]) => ROLES_FOR[action][0] === role && ROLES_FOR[action].length === people).map(([, words]) => words);
  const extra = EXTRA[role]?.[people === 1 ? "alone" : "together"];
  return extra ? [extra, ...found] : found;
}

export function PeopleTable() {
  const second = personFor("finance_lead");
  return (
    <Table label="Who may do what" head={<><Th className="w-[22%]">Person</Th><Th className="w-[42%]">Decides alone</Th><Th>Needs {second.name} as well</Th></>}>
      {PEOPLE.map((person) => (
        <Row key={person.id}>
          <Td wide className="font-medium"><PersonName person={person} /><span className="block pl-6.5 text-xs font-normal text-ink-faint">{person.title}</span></Td>
          <Td wide><Actions items={mayDo(person.role, 1)} label="Alone" /></Td>
          <Td wide>
            {person === second
              ? <span className="text-ink-soft">The second person for the others</span>
              : <Actions items={mayDo(person.role, 2)} label={`With ${second.name}`} />}
          </Td>
        </Row>
      ))}
    </Table>
  );
}

function Actions({ items, label }: { items: string[]; label: string }) {
  if (items.length === 0) return <span className="text-ink-faint max-md:hidden">Nothing</span>;
  return (
    <>
      <span className="text-xs text-ink-faint md:hidden">{label}</span>
      <ul className="grid gap-1">{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </>
  );
}
