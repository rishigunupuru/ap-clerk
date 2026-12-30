"use client";
/** Loads one answer from the server for a screen. A null address means "not yet". */
import { useCallback, useEffect, useState } from "react";
import { ApiError, getJson, messageOf } from "./api";

export function useLoad<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [problem, setProblem] = useState<{ message: string; notFound: boolean } | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!url) return;
    let stopped = false;
    async function load(address: string) {
      try {
        const next = await getJson<T>(address);
        if (stopped) return;
        setData(next);
        setProblem(null);
      } catch (error) {
        if (!stopped) setProblem({ message: messageOf(error), notFound: error instanceof ApiError && error.status === 404 });
      }
    }
    load(url);
    return () => { stopped = true; };
  }, [url, tries]);

  const reload = useCallback(() => setTries((n) => n + 1), []);
  return { data, setData, problem, reload };
}
