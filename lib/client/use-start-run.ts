"use client";
/** Starts an invoice from a button and moves to its page as soon as the server knows about it. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { messageOf } from "./api";
import { startRun, type RunInput } from "./live-runs";

export function useStartRun() {
  const router = useRouter();
  /** Which button was pressed, so only that one shows a spinner. */
  const [starting, setStarting] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  /** `replaces` is for starting the invoice on screen again. Its page is gone afterwards, so "back" must not lead to it. */
  async function start(button: string, input: RunInput, replaces = false) {
    setStarting(button);
    setProblem(null);
    try {
      const page = `/runs/${await startRun(input)}`;
      if (replaces) router.replace(page);
      else router.push(page);
    } catch (error) {
      setProblem(messageOf(error));
      setStarting(null);
    }
  }

  return { start, starting, problem };
}
