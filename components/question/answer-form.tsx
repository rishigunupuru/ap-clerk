"use client";
/** Choose one answer, type what it needs, and record it. For questions where at least one answer needs a reason or a value. */
import { useState, type FormEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { RadioCards, TextArea, TextInput } from "@/components/ui/field";
import { focusFirstError } from "@/lib/client/focus";
import type { AnswersProps } from "./answer-buttons";
import { typedPart } from "./typed-part";
import { cardFor } from "./words";

export function AnswerForm({ legend, choices, sending, onSend, deliveryHref }: AnswersProps & { legend: string }) {
  const [label, setLabel] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [hasTried, setHasTried] = useState(false);
  const chosen = choices.find((choice) => choice.label === label);
  const part = chosen && typedPart(chosen);
  const isMissing = part != null && typed.trim() === "";

  function choose(next: string) {
    setLabel(next);
    setHasTried(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isMissing) return focusFirstError(event.currentTarget, () => setHasTried(true));
    if (chosen) onSend(part ? part.fill(typed.trim()) : chosen.action);
  }

  const texts = part && { label: part.label, hint: part.hint, error: hasTried && isMissing ? part.missing : null };
  return (
    <form onSubmit={submit} noValidate className="@container mt-4 space-y-4">
      <RadioCards legend={legend} choices={choices.map(cardFor)} value={label} onChange={choose} disabled={sending !== null} />
      {texts && (part.kind === "reason"
        ? <TextArea {...texts} rows={2} maxLength={300} value={typed} onChange={(event) => setTyped(event.target.value)} />
        : <TextInput {...texts} type={part.kind} maxLength={100} value={typed} onChange={(event) => setTyped(event.target.value)} />)}
      {chosen?.opens === "delivery"
        ? <ButtonLink tone="primary" size="large" icon="package" href={deliveryHref} className="w-full @md:w-auto">Open the delivery form</ButtonLink>
        : <Button type="submit" tone="primary" size="large" disabled={!chosen} loading={sending !== null} className="w-full @md:w-auto">Record the answer</Button>}
    </form>
  );
}
