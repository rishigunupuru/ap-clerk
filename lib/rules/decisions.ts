/**
 * What people's earlier decisions mean for the rules: which corrections count,
 * and how far a two-person approval has got.
 */
import { parseAmount } from "../money";
import { ROLES_FOR } from "../people";
import type { Action, ActionType, EditableField, HumanDecision, Reading, ReadingQuality } from "../types";
import { sumsAddUp } from "./sums";

export type DecisionOf<T extends ActionType> = HumanDecision & { action: Extract<Action, { type: T }> };

/** Decisions of one kind, made by someone who is allowed to make them. */
export function decisionsOf<T extends ActionType>(decisions: HumanDecision[], type: T): DecisionOf<T>[] {
  const roles = ROLES_FOR[type];
  return decisions.filter((d): d is DecisionOf<T> => d.action.type === type && (roles === "anyone" || roles.includes(d.role)));
}

const AMOUNTS: EditableField[] = ["taxable", "total", "cgst", "sgst", "igst"];

/**
 * A field can be corrected when the reading was in doubt: blank, not found in the PDF, read two ways,
 * a date in the future, our own GSTIN on a scan, or amounts that don't add up. Anything read clearly stays.
 * Otherwise one person could rename a duplicate, swap a bank account or change the tax.
 */
function canCorrect(field: EditableField, reading: Reading, quality: ReadingQuality, today: string): boolean {
  const { value } = reading[field];
  return value === null || value === ""
    || quality.quotesNotFound.includes(field)
    || quality.disagreements.some((d) => d.field === field)
    || (field === "invoiceDate" && String(value) > today)
    || (field === "buyerGstin" && quality.isScan)
    || (AMOUNTS.includes(field) && !sumsAddUp(reading));
}

/** Puts people's corrections into the reading. A corrected field is no longer in doubt. */
export function applyCorrections(reading: Reading, quality: ReadingQuality, decisions: HumanDecision[], today: string) {
  const fixed = { ...reading };
  let { quotesNotFound, disagreements } = quality;
  for (const { action } of decisionsOf(decisions, "correct_field")) {
    const { field } = action;
    const text = action.value.trim();
    const value = AMOUNTS.includes(field) ? parseAmount(text) : text;
    if (value === null || value === "" || !canCorrect(field, reading, quality, today)) continue;
    Object.assign(fixed, { [field]: { ...reading[field], value } });
    quotesNotFound = quotesNotFound.filter((name) => name !== field);
    disagreements = disagreements.filter((d) => d.field !== field);
  }
  return { reading: fixed, quality: { ...quality, quotesNotFound, disagreements } };
}

/** A price approval covers the invoice as it was. If the order, a line or a field changes later, it is asked again. */
export function sinceLastChange(decisions: HumanDecision[]): HumanDecision[] {
  const changes: ActionType[] = ["confirm_po", "match_line", "correct_field"];
  return decisions.slice(decisions.findLastIndex((d) => changes.includes(d.action.type)) + 1);
}

export interface TwoPeople {
  first: HumanDecision | null;
  /** Set once a different person with the second role has agreed to the same thing. */
  second: HumanDecision | null;
}

/** Follows a two-person decision. A new proposal from the first role starts it again. */
export function twoPeople(decisions: HumanDecision[], types: ActionType[]): TwoPeople {
  let state: TwoPeople = { first: null, second: null };
  for (const decision of decisions.filter((d) => types.includes(d.action.type))) {
    const [firstRole, secondRole] = ROLES_FOR[decision.action.type];
    if (decision.role === firstRole) {
      state = { first: decision, second: null };
    } else if (decision.role === secondRole && state.first && state.first.personId !== decision.personId && sameProposal(state.first.action, decision.action)) {
      state = { ...state, second: decision };
    }
  }
  return state;
}

function sameProposal(a: Action, b: Action): boolean {
  if (a.type === "raise_po" && b.type === "raise_po") return a.amount === b.amount;
  return a.type === b.type;
}

/** ' ("they changed banks")', or nothing when no reason was given. */
export function reasonOf(decision: HumanDecision): string {
  const reason = "reason" in decision.action ? decision.action.reason?.trim() : "";
  return reason ? ` ("${reason}")` : "";
}
