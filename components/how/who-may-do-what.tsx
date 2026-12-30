/** Who may do what, taken from the same table the server checks before it lets anyone act. */
import { Table, Td, Th } from "@/components/table";
import { personFor, ROLES_FOR } from "@/lib/people";
import type { ActionType, Role } from "@/lib/types";

const DECISIONS: [ActionType, string][] = [
  ["confirm_po", "Confirm which purchase order an invoice is for"],
  ["match_line", "Match an invoice line to an order line"],
  ["correct_field", "Correct a field that was read wrongly"],
  ["not_duplicate", "Say that a possible duplicate is a different invoice"],
  ["replace_earlier", "Replace an earlier copy with the corrected one"],
  ["accept_age", "Accept an old invoice"],
  ["credit_note", "Record a credit note"],
  ["assign_delivery", "Say which invoice a delivery is for"],
  ["confirm_service", "Confirm a month's service"],
  ["accept_price", "Accept a price rise"],
  ["raise_po", "Increase a purchase order"],
  ["bank_misprint", "Bank details are a misprint: pay the account on file"],
  ["bank_genuine", "Bank details really changed: update our record"],
  ["finance_signoff", "Sign off a high-value invoice"],
  ["reject", "Reject an invoice"],
];

const nameOf = (role: Role) => `${personFor(role).name}, ${personFor(role).title}`;

function whoMay(action: ActionType): string {
  const roles = ROLES_FOR[action];
  if (roles === "anyone") return "Whoever the question is for";
  if (action === "accept_price") return `${nameOf(roles[0])}. A large rise also needs ${nameOf(roles[1])}`;
  return roles.map(nameOf).join(", then ");
}

export function WhoMayDoWhat() {
  return (
    <Table label="Who may do what">
      <thead><tr><Th>Decision</Th><Th>Who</Th></tr></thead>
      <tbody>
        <tr><Td>Record a delivery</Td><Td>{nameOf("receiver")}, and nobody else</Td></tr>
        {DECISIONS.map(([action, words]) => <tr key={action}><Td className="md:w-1/2">{words}</Td><Td>{whoMay(action)}</Td></tr>)}
      </tbody>
    </Table>
  );
}
