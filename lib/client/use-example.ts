"use client";
/** What a visitor can do after an example: run it again from the start, send the same file a second time, or go on to the next one. */
import { useRouter } from "next/navigation";
import { EXAMPLES, type Example } from "../demo/examples";
import { useStartRun } from "./use-start-run";

export function useExample(key: string) {
  const router = useRouter();
  const { start, starting, problem } = useStartRun();
  const index = EXAMPLES.findIndex((example) => example.key === key);
  const example = EXAMPLES[index];
  const next = EXAMPLES[(index + 1) % EXAMPLES.length];

  function run(button: string, { key, opens, poNumbers }: Example, replaces: boolean) {
    // The delivery example has three invoices, so it starts on the page of their order.
    if (opens === "order") router.push(`/orders/${poNumbers[0]}?example=${key}`);
    else start(button, { example: key }, replaces);
  }

  return {
    next,
    runNext: () => run("next", next, false),
    /** Clears this example's earlier invoices first, so it always starts fresh. */
    runAgain: () => run("again", example, true),
    /** Null for the delivery example, because one button can't open three invoices. */
    sendTwice: example.opens === "run" ? () => start("twice", { example: key, again: true }) : null,
    /** The button that was pressed: "next", "again" or "twice". */
    starting,
    problem,
  };
}
