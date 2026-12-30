/** A titled part of a page. A thin rule separates it from the part above, so there are no boxes inside boxes. */
import type { ReactNode } from "react";
import { Icon } from "./icons";

interface PanelProps {
  title: string;
  /** A short summary on the right of the title. */
  aside?: ReactNode;
  children: ReactNode;
}

export function Panel({ title, aside, children }: PanelProps) {
  return (
    <section aria-label={title} className="border-t border-ink pt-3">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-lg font-semibold">{title}</h2>
        {aside && <div className="text-sm text-ink-soft">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

/** A closed line that opens to show more, such as the checks that passed. */
export function More({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-10 items-center gap-1.5 text-sm font-medium text-accent">
        <Icon name="chevron-right" className="transition-transform group-open:rotate-90" />
        {summary}
      </summary>
      {children}
    </details>
  );
}
