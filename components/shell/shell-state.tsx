"use client";
/** What the frame and the screens share: the page name in the breadcrumb, and how many invoices wait for a person. */
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState } from "react";
import { getJson } from "@/lib/client/api";
import type { SessionView } from "@/lib/views";

interface ShellState {
  pageName: string | null;
  setPageName: (name: string | null) => void;
  /** Null until the first answer from the server. */
  waiting: number | null;
  /** Call this after something changed an invoice, so the count in the sidebar follows. */
  refreshWaiting: () => void;
}

const ShellContext = createContext<ShellState | null>(null);

export function ShellProvider({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [pageName, setPageName] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<number | null>(null);

  const refreshWaiting = useCallback(() => {
    // If this fails, the last known count stays. The screen itself reports a lost connection.
    getJson<SessionView>("/api/session").then((session) => setWaiting(session.needsPerson), () => {});
  }, []);

  // Counted again on every page, because the visitor may have answered a question on the last one.
  useEffect(refreshWaiting, [refreshWaiting, path]);

  return <ShellContext value={{ pageName, setPageName, waiting, refreshWaiting }}>{children}</ShellContext>;
}

export function useShell(): ShellState {
  const state = useContext(ShellContext);
  if (!state) throw new Error("useShell only works inside ShellProvider");
  return state;
}

/** Names the current page in the breadcrumb and the browser tab, e.g. "NOS-360". Pass null while the name is still loading. */
export function usePageName(name: string | null): void {
  const { setPageName } = useShell();
  useEffect(() => {
    setPageName(name);
    return () => setPageName(null);
  }, [name, setPageName]);

  // Next.js sometimes adds its own title just after the page appears. Then ours is written again.
  useLayoutEffect(() => {
    if (!name) return;
    const write = () => { document.title = `${name} | AP Clerk`; };
    write();
    const observer = new MutationObserver(write);
    observer.observe(document.head, { childList: true });
    return () => observer.disconnect();
  }, [name]);
}
