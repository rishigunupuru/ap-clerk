/** What a screen or card shows when there is nothing in it, or when it couldn't load. Both say what to do next. */
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons";
import { Button } from "./button";

interface EmptyStateProps {
  title: string;
  children?: ReactNode;
  icon?: IconName;
  /** A button that leads out of the emptiness. */
  action?: ReactNode;
}

export function EmptyState({ title, children, icon = "file", action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center px-4 py-12 text-center">
      <span className="mb-3 grid size-9 place-items-center rounded-md border border-rule bg-sheet text-ink-faint"><Icon name={icon} /></span>
      <h2 className="text-base font-semibold">{title}</h2>
      {children && <div className="mt-1 max-w-md text-ink-soft">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Only for failures of the system or the connection. Never for a held invoice. */
export function ErrorState({ title = "This couldn't be loaded", message, onRetry }: { title?: string; message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center px-4 py-12 text-center">
      <span className="mb-3 grid size-9 place-items-center rounded-md border border-problem-line bg-problem-wash text-problem"><Icon name="warning" /></span>
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mt-1 max-w-md text-ink-soft">{message}</p>
      {onRetry && <Button icon="refresh" onClick={onRetry} className="mt-4">Try again</Button>}
    </div>
  );
}
