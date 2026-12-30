/** Who may do what. The server uses this, so nobody can act for someone else by changing the screen. */
import { PEOPLE } from "./demo/data";
import type { ActionType, Person, Role } from "./types";

/** Two roles mean two different people must agree, in this order. "anyone" is whoever holds the question. */
export const ROLES_FOR: Record<ActionType, Role[] | "anyone"> = {
  confirm_po: ["ap_reviewer"],
  correct_field: ["ap_reviewer"],
  not_duplicate: ["ap_reviewer"],
  replace_earlier: ["ap_reviewer"],
  accept_age: ["ap_reviewer"],
  accept_text: ["ap_reviewer"],
  credit_note: ["ap_reviewer"],
  // A small rise needs the buyer. A large one also needs the finance lead; the rules decide which it is.
  accept_price: ["buyer", "finance_lead"],
  raise_po: ["procurement", "finance_lead"],
  bank_misprint: ["ap_reviewer", "finance_lead"],
  bank_genuine: ["ap_reviewer", "finance_lead"],
  confirm_service: ["buyer"],
  assign_delivery: ["receiver"],
  finance_signoff: ["finance_lead"],
  reject: "anyone",
};

export function personFor(role: Role): Person {
  const person = PEOPLE.find((p) => p.role === role);
  if (!person) throw new Error(`Nobody has the role ${role}`);
  return person;
}
