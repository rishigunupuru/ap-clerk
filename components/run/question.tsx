"use client";
/** The one question, on a card with the name of the person it is for. Their answer goes to the server, which checks everything again. */
import { useState } from "react";
import { Button, ButtonLink } from "@/components/button";
import { Problem } from "@/components/notice";
import { PersonCard } from "@/components/person-card";
import { Words } from "@/components/words";
import { messageOf, postJson } from "@/lib/client/api";
import { personFor } from "@/lib/people";
import type { Action, Choice } from "@/lib/types";
import type { ActionResult, RunDetail } from "@/lib/views";
import { blankIn, TypedAnswer } from "./typed-answer";

export function Question({ run, onDone }: { run: RunDetail; onDone: (result: ActionResult) => void }) {
  const [hasContinued, setHasContinued] = useState(false);
  const [chosen, setChosen] = useState<Choice | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const question = run.decision?.question;
  if (!question) return null;
  const person = run.acting ?? personFor(question.role);
  // Many questions start with the reason, which is already the heading of the page.
  const text = question.text.replace(run.sentence, "").trim();
  const first = run.firstApproval;

  async function send(action: Action) {
    setIsSending(true);
    setProblem(null);
    try {
      onDone(await postJson<ActionResult>(`/api/runs/${run.id}/actions`, { action, attempt: run.attempts.length }));
    } catch (error) {
      setProblem(messageOf(error));
      setIsSending(false);
    }
  }

  function choose(choice: Choice) {
    setChosen(choice);
    if (!blankIn(choice)) send(choice.action);
  }

  // Two people must agree: the second one takes over on purpose, not by clicking on.
  if (first && !hasContinued) {
    return (
      <PersonCard person={person} first={first.person}>
        <p className="max-w-[60ch] text-lg font-medium">{first.person.name} chose &ldquo;{first.actionLabel}&rdquo;. A second person has to agree.</p>
        {first.reason && <p className="mt-1 text-ink-soft">{first.person.name}&apos;s reason: {first.reason}</p>}
        <Button tone="main" className="mt-4" onClick={() => setHasContinued(true)}>Continue as {person.name}, {person.title.toLowerCase()}</Button>
      </PersonCard>
    );
  }

  const blank = chosen && blankIn(chosen);
  return (
    <PersonCard person={person} first={first?.person}>
      <p className="max-w-[60ch] text-lg font-medium"><Words>{text}</Words></p>
      {blank ? (
        <TypedAnswer blank={blank} isSending={isSending} onSend={send} onBack={() => setChosen(null)} />
      ) : (
        <div className="mt-4 flex flex-wrap gap-3">
          {question.choices.map((choice) =>
            choice.opens === "delivery" ? (
              <ButtonLink key={choice.label} tone={choice.tone} href={`/orders/${run.decision?.poNumber}?invoice=${run.id}`}>{choice.label}</ButtonLink>
            ) : (
              <Button key={choice.label} tone={choice.tone} busy={isSending && chosen === choice} disabled={isSending} onClick={() => choose(choice)}>{choice.label}</Button>
            ),
          )}
        </div>
      )}
      {problem && <div className="mt-4"><Problem message={problem} /></div>}
      <p className="mt-4 text-xs text-ink-soft">You are standing in for {person.name}. The people in this demo are simulated.</p>
    </PersonCard>
  );
}
