"use client";
/** Loads the invoices on this order that wait for a person, with their questions, and sends the answers. */
import { useEffect, useState } from "react";
import { getJson, messageOf, postJson } from "@/lib/client/api";
import type { Action } from "@/lib/types";
import type { ActionResult, OrderView, RunDetail } from "@/lib/views";
import { byNumber, isWaiting } from "./words";

export type AnswerFn = (run: RunDetail, action: Action) => Promise<void>;

/** `onAnswered` runs after every answer, also after a refused one, because then the question on screen was out of date. */
export function useAnswers(order: OrderView, onAnswered: () => void) {
  const [waiting, setWaiting] = useState<RunDetail[]>([]);
  /** The answer on its way, so only its button shows a spinner. */
  const [sending, setSending] = useState<Action | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** The last answer that closed a question, shown until the next one. */
  const [closed, setClosed] = useState<{ action: Action; result: ActionResult } | null>(null);
  /** The invoice answered last. The keyboard follows it to its next question. */
  const [answeredId, setAnsweredId] = useState<string | null>(null);

  // A new order object means that something changed, so the questions may have changed too.
  useEffect(() => {
    let stopped = false;
    const ids = byNumber(order.invoices).filter(isWaiting).map(({ id }) => id);
    Promise.all(ids.map((id) => getJson<RunDetail>(`/api/runs/${id}`)))
      .then((runs) => { if (!stopped) setWaiting(runs); }, (error) => { if (!stopped) setProblem(messageOf(error)); });
    return () => { stopped = true; };
  }, [order]);

  const answer: AnswerFn = async (run, action) => {
    setSending(action);
    setProblem(null);
    try {
      const result = await postJson<ActionResult>(`/api/runs/${run.id}/actions`, { action, attempt: run.attempts.length });
      // After the first of two people, the question stays open for the second.
      setClosed(result.run.firstApproval ? null : { action, result });
      setWaiting((runs) => runs.map((one) => (one.id === run.id ? result.run : one)).filter(isWaiting));
      setAnsweredId(run.id);
    } catch (error) {
      setProblem(messageOf(error));
    }
    setSending(null);
    onAnswered();
  };

  return { waiting, sending, problem, closed, answeredId, answer };
}
