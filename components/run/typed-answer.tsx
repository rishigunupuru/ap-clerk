"use client";
/** Some answers need something typed first: the right value, a credit note number, or a reason. */
import { useState, type FormEvent } from "react";
import { Button } from "@/components/button";
import { TextArea, TextField } from "@/components/field";
import type { Action, Choice } from "@/lib/types";

interface Blank {
  kind: "reason" | "text" | "date";
  label: string;
  hint: string;
  /** Shown when nothing was typed. */
  missing: string;
  button: string;
  /** Puts the typed words into the action. */
  fill: (typed: string) => Action;
}

/** What has to be typed before this choice can be sent, or null. The rules leave a value empty when a person must supply it. */
export function blankIn({ action, label, needsReason }: Choice): Blank | null {
  if (action.type === "correct_field" && action.value === "") {
    return {
      kind: action.field === "invoiceDate" ? "date" : "text",
      label: "What does the invoice say?", hint: "Copy it exactly as it is printed.", missing: "Type what is printed first.",
      button: "Save and check again", fill: (value) => ({ ...action, value }),
    };
  }
  if (action.type === "credit_note" && action.number === "") {
    return {
      kind: "text", label: "Credit note number", hint: "Printed at the top of the supplier's credit note.", missing: "Type the credit note number first.",
      button: "Save and check again", fill: (number) => ({ ...action, number }),
    };
  }
  if (needsReason) {
    return {
      kind: "reason", label: `Why "${label}"?`, hint: "Kept in the record of this invoice.", missing: "Write a short reason first. It is kept in the record.",
      button: label, fill: (reason) => ({ ...action, reason }) as Action,
    };
  }
  return null;
}

interface TypedAnswerProps {
  blank: Blank;
  isSending: boolean;
  onSend: (action: Action) => void;
  onBack: () => void;
}

export function TypedAnswer({ blank, isSending, onSend, onBack }: TypedAnswerProps) {
  const [typed, setTyped] = useState("");
  const [hasTried, setHasTried] = useState(false);
  const isEmpty = typed.trim() === "";
  const texts = { label: blank.label, hint: blank.hint, error: hasTried && isEmpty ? blank.missing : null };

  function submit(event: FormEvent) {
    event.preventDefault();
    if (isEmpty) setHasTried(true);
    else onSend(blank.fill(typed.trim()));
  }

  return (
    <form onSubmit={submit} className="mt-4 max-w-xl space-y-3">
      {blank.kind === "reason"
        ? <TextArea {...texts} autoFocus maxLength={300} value={typed} onChange={(event) => setTyped(event.target.value)} />
        : <TextField {...texts} autoFocus maxLength={100} type={blank.kind} value={typed} onChange={(event) => setTyped(event.target.value)} />}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" tone="main" busy={isSending}>{blank.button}</Button>
        <Button disabled={isSending} onClick={onBack}>Go back</Button>
      </div>
    </form>
  );
}
