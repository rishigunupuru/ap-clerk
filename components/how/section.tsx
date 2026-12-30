/** One part of "How it works", with an address of its own so other screens can link to it. */
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

interface SectionProps {
  id: string;
  title: string;
  /** What this part says, in a sentence or two. */
  intro: ReactNode;
  children: ReactNode;
}

export function Section({ id, title, intro, children }: SectionProps) {
  return (
    <Card id={id} aria-labelledby={`${id}-title`}>
      {/* The line overlaps the top line of a table that follows, so there is never a double one. */}
      <div className="border-b md:-mb-px border-rule px-4 py-3.5">
        <h2 id={`${id}-title`} className="text-lg font-semibold">{title}</h2>
        <p className="mt-0.5 max-w-3xl text-ink-soft">{intro}</p>
      </div>
      {children}
    </Card>
  );
}

/** Running text at the end of a part, kept to a comfortable line length. */
export function Text({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="px-4 py-3.5 not-first:border-t not-first:border-rule">
      {title && <h3 className="font-semibold">{title}</h3>}
      <p className="max-w-3xl text-ink-soft">{children}</p>
    </div>
  );
}
