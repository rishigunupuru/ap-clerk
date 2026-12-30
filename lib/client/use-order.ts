"use client";
/**
 * Loads one purchase order and keeps its invoices up to date.
 * It can first start an example whose invoices all belong to this order. The server reads them at the same time.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { RunListItem, OrderView } from "../views";
import { messageOf } from "./api";
import { followRuns } from "./live-runs";
import { useLoad } from "./use-load";

const ASK_AGAIN_MS = 1500;

/** An invoice this page has just started. The server may not list it on the order until its order number has been read. */
export interface StartedRun {
  runId: string;
  fileName: string;
  /** How it ended, once the live stream has said so. */
  result: Pick<RunListItem, "state" | "outcome" | "sentence"> | null;
}

export function useOrder(poNumber: string, exampleKey: string | null) {
  // Starting an example clears its earlier invoices, so the order is loaded only after that.
  const [isStarting, setIsStarting] = useState(exampleKey !== null);
  const [isReading, setIsReading] = useState(exampleKey !== null);
  const [started, setStarted] = useState<StartedRun[]>([]);
  const [startProblem, setStartProblem] = useState<string | null>(null);
  const { data: order, setData: setOrder, problem, reload } = useLoad<OrderView>(isStarting ? null : `/api/orders/${encodeURIComponent(poNumber)}`);

  const startExample = useCallback(async (key: string) => {
    let hasRuns = false;
    const finish = (id: string, result: StartedRun["result"]) => setStarted((runs) => runs.map((run) => (run.runId === id ? { ...run, result } : run)));
    setStartProblem(null);
    setStarted([]);
    setIsReading(true);
    try {
      await followRuns({ example: key }, (event) => {
        if (event.type === "run") {
          hasRuns = true;
          setStarted((runs) => [...runs, { runId: event.runId, fileName: event.fileName, result: null }]);
          setIsStarting(false);
          // Without "?example" in the address, going back or reloading doesn't start it all over again.
          window.history.replaceState(null, "", window.location.pathname);
        }
        if (event.type === "error" && !event.runId) setStartProblem(event.message);
        if (event.type === "error" && event.runId) finish(event.runId, { state: "could_not_finish", outcome: null, sentence: event.message });
        if (event.type === "done") finish(event.runId, event);
        if (event.type === "done" || event.type === "error") reload();
      });
    } catch (error) {
      // If the connection drops halfway, the server carries on, and the page asks it how far it got.
      if (!hasRuns) setStartProblem(messageOf(error));
    }
    setIsStarting(false);
    setIsReading(false);
    reload();
  }, [reload]);

  const hasStarted = useRef(false);
  useEffect(() => {
    if (!exampleKey || hasStarted.current) return;
    hasStarted.current = true;
    startExample(exampleKey);
  }, [exampleKey, startExample]);

  // Invoices that this browser isn't following live: after a reload, or after the connection dropped.
  const isListed = (id: string) => order?.invoices.some((invoice) => invoice.id === id);
  const isWaiting = !isReading && order !== null
    && (order.invoices.some((invoice) => invoice.state === "running") || started.some((run) => !run.result && !isListed(run.runId)));
  useEffect(() => {
    if (!isWaiting) return;
    const timer = setTimeout(reload, ASK_AGAIN_MS);
    return () => clearTimeout(timer);
  }, [order, isWaiting, reload]);

  return { order, setOrder, started, isWorking: isReading || isWaiting, startProblem, startExample, problem, reload };
}
