/** Some answers need something typed: the value on the page, a credit note number, or a reason. The rules leave that part empty. */
import { personFor } from "@/lib/people";
import type { Action, Choice } from "@/lib/types";

export interface TypedPart {
  kind: "reason" | "text" | "date";
  label: string;
  hint: string;
  /** Shown when nothing was typed. */
  missing: string;
  /** Puts the typed words into the action. */
  fill: (typed: string) => Action;
}

/** Null when the answer can be sent as it is. */
export function typedPart({ action, needsReason }: Choice): TypedPart | null {
  if (action.type === "correct_field" && action.value === "") {
    return {
      kind: action.field === "invoiceDate" ? "date" : "text", label: "What does the invoice say?", hint: "Copy it exactly as it is printed.",
      missing: "Type what is printed first.", fill: (value) => ({ ...action, value }),
    };
  }
  if (action.type === "credit_note" && action.number === "") {
    return {
      kind: "text", label: "Credit note number", hint: "Printed at the top of the supplier's credit note.",
      missing: "Type the credit note number first.", fill: (number) => ({ ...action, number }),
    };
  }
  if (!needsReason) return null;
  if (action.type === "bank_misprint" || action.type === "bank_genuine") {
    const { name } = personFor("finance_lead");
    return {
      kind: "reason", label: "Who did you speak to, and what did they say?", hint: `${name} reads this before he agrees.`,
      missing: `Write it down first. ${name} needs it to decide.`, fill: (reason) => ({ ...action, reason }),
    };
  }
  return {
    kind: "reason", label: "Reason", hint: "One sentence. It is kept in the record of this invoice.",
    missing: "Write a short reason first. It is kept in the record.", fill: (reason) => ({ ...action, reason }) as Action,
  };
}
