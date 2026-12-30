"use client";
/** Sends a person's answer to the server, which records it and checks the invoice again. */
import { useState } from "react";
import type { Action } from "../types";
import type { ActionResult, RunDetail } from "../views";
import { ApiError, messageOf, postJson } from "./api";

export interface AnswerProblem {
  message: string;
  /** True when the question changed after the page was opened, so the page has to load the new one. */
  isOutOfDate: boolean;
}

export function useAnswer(run: RunDetail, onDone: (result: ActionResult) => void) {
  /** The answer on its way, so only its button shows a spinner. */
  const [sending, setSending] = useState<Action | null>(null);
  const [problem, setProblem] = useState<AnswerProblem | null>(null);

  async function send(action: Action) {
    setSending(action);
    setProblem(null);
    try {
      // `attempt` tells the server which question this answers. If the invoice was checked again since, it refuses.
      onDone(await postJson<ActionResult>(`/api/runs/${run.id}/actions`, { action, attempt: run.attempts.length }));
    } catch (error) {
      setProblem({ message: messageOf(error), isOutOfDate: error instanceof ApiError && error.status === 409 });
      setSending(null);
    }
  }

  return { send, sending, problem, clearProblem: () => setProblem(null) };
}
