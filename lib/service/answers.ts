/** Is this answer one the current question offers, who gives it, and did they type everything it needs? */
import { PEOPLE } from "../demo/data";
import { personFor, ROLES_FOR } from "../people";
import { parseAmount } from "../money";
import { parseAccountNumber, parseCode, parseDate, parseText } from "../reading/parse";
import type { Action, Choice, Decision, EditableField, Person, PoLine, Question } from "../types";
import { reasonIn } from "./action-words";
import { ServiceError } from "./errors";

/** The button that was pressed, or null when the question doesn't have it. */
export function findButton(action: Action, question: Question | null): Choice | null {
  return question?.choices.find((choice) => !choice.opens && isSameButton(choice.action, action)) ?? null;
}

/** Everything must match, except the reason and what the button leaves empty for the person to type. */
function isSameButton(offered: Action, given: Action): boolean {
  const sent = given as unknown as Record<string, unknown>;
  return Object.entries(offered).every(([name, value]) => name === "reason" || value === "" || sent[name] === value);
}

/** The AP reviewer may match a line or record a credit note at any time while the invoice is open. */
export function isAlwaysAllowed(action: Action, decision: Decision, orderLines: PoLine[]): boolean {
  if (action.type === "match_line") {
    return decision.lineMatches.some((match) => match.invoiceLineNo === action.invoiceLineNo)
      && orderLines.some((line) => line.lineNo === action.poLineNo);
  }
  return action.type === "credit_note" && decision.ledger.billed.some((line) => line.lineNo === action.lineNo);
}

/** Worked out here and never taken from the request, so nobody can act for someone else by changing the screen. */
export function whoActs(action: Action, question: Question | null): Person {
  const roles = ROLES_FOR[action.type];
  if (question && (roles === "anyone" || roles.includes(question.role))) return PEOPLE.find((person) => person.id === question.personId)!;
  if (roles === "anyone") throw new ServiceError(409, "Nobody has been asked about this invoice.");
  return personFor(roles[0]);
}

/** Returns the answer with typed values in the form the rules expect, or refuses it with what is missing. */
export function completeAnswer(action: Action, needsReason: boolean): Action {
  if (needsReason && !reasonIn(action)) throw new ServiceError(400, "Write a short reason first. It is kept in the record.");
  if (action.type === "credit_note" && !parseText(action.number)) throw new ServiceError(400, "Type the credit note number first.");
  return action.type === "correct_field" ? { ...action, value: readTyped(action.field, action.value) } : action;
}

function readTyped(field: EditableField, typed: string): string {
  const read = (parse: (text: string) => string | null, example: string) => {
    const value = parse(typed);
    if (value === null) throw new ServiceError(400, `"${typed}" can't be read. Type it like this: ${example}.`);
    return value;
  };
  switch (field) {
    case "invoiceDate": return read(parseDate, "28/12/2026");
    case "supplierGstin": case "buyerGstin": return read(parseCode, "36AAZCD0000F1ZX");
    case "bankAccount": return read(parseAccountNumber, "50200011100011");
    case "taxable": case "total": case "cgst": case "sgst": case "igst":
      return read((text) => (parseAmount(text) === null ? null : text.trim()), "1,20,360.00");
    default: return read(parseText, "the words as they are printed");
  }
}
