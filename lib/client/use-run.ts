"use client";
/** Loads one invoice and keeps it up to date: from the live stream if this browser started it, otherwise by asking every 1.5 seconds. */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { RunDetail } from "../views";
import { ApiError, getJson, messageOf } from "./api";
import { getLiveRun, onLiveChange } from "./live-runs";

const ASK_AGAIN_MS = 1500;

export function useRun(id: string) {
  const live = useSyncExternalStore(onLiveChange, () => getLiveRun(id), () => undefined);
  const [run, setRun] = useState<RunDetail | null>(null);
  const [problem, setProblem] = useState<{ message: string; notFound: boolean } | null>(null);
  const [tries, setTries] = useState(0);
  const isStreaming = live?.connection === "open";

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    async function load() {
      try {
        const next = await getJson<RunDetail>(`/api/runs/${id}`);
        if (stopped) return;
        setRun(next);
        setProblem(null);
        if (next.state === "running" && !isStreaming) timer = setTimeout(load, ASK_AGAIN_MS);
      } catch (error) {
        if (!stopped) setProblem({ message: messageOf(error), notFound: error instanceof ApiError && error.status === 404 });
      }
    }

    load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
    // Runs again when the stream closes, to fetch the finished invoice.
  }, [id, isStreaming, tries]);

  const reload = useCallback(() => setTries((n) => n + 1), []);

  // Live progress is newer than the last answer from the server, unless the connection dropped.
  const progress = live && (!run || live.connection !== "dropped") ? live.stages : run?.stages ?? null;
  return { run, setRun, progress, startedAt: live?.startedAt, fileName: run?.file.name ?? live?.fileName ?? null, problem, reload };
}
