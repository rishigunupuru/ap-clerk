/** Messages about the state of a screen: something to know, something that failed, nothing here yet, still loading. */
import type { ReactNode } from "react";
import { Button } from "./button";
import { Icon } from "./icons";

export function Notice({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="flex gap-2 rounded bg-accent-wash px-3 py-2.5 text-sm">
      <Icon name="note" className="mt-0.5 text-accent" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Red, and only for failures of the system or the connection. Never for a held invoice. */
export function Problem({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded bg-problem-wash px-3 py-2.5 text-sm">
      <p className="flex min-w-0 flex-1 gap-2">
        <Icon name="warning" className="mt-0.5 text-problem" />
        <span className="min-w-0">{message}</span>
      </p>
      {onRetry && <Button onClick={onRetry}>Try again</Button>}
    </div>
  );
}

/** Something the person should look at again. The system works; what was typed is the question. */
export function Caution({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-2 rounded bg-held-wash px-3 py-2 text-sm">
      <Icon name="note" className="mt-0.5 text-held" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-y border-rule py-10">
      <h2 className="text-lg font-medium">{title}</h2>
      <div className="mt-1 text-ink-soft">{children}</div>
    </div>
  );
}

export function Loading({ what }: { what: string }) {
  return (
    <p role="status" className="flex items-center gap-2 py-10 text-ink-soft">
      <Icon name="working" /> Loading {what}
    </p>
  );
}
