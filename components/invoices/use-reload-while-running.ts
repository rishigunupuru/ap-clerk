"use client";
/** While an invoice is still being checked, asks the server again every two seconds, so its row and the count in the sidebar follow. */
import { useEffect } from "react";
import { useShell } from "@/components/shell/shell-state";
import type { RunListItem } from "@/lib/views";

export function useReloadWhileRunning(runs: RunListItem[] | undefined, reload: () => void): void {
  const { refreshWaiting } = useShell();
  const isRunning = runs?.some((run) => run.state === "running") ?? false;
  useEffect(() => {
    if (!isRunning) return;
    const timer = setInterval(() => {
      reload();
      refreshWaiting();
    }, 2000);
    return () => clearInterval(timer);
  }, [isRunning, reload, refreshWaiting]);
}
