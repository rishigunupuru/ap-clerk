/** One part of "How it works", with an address of its own so other screens can link to it. */
import type { ReactNode } from "react";

export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6 space-y-4 border-t border-ink pt-3">
      <h2 id={`${id}-title`} className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Running text, kept to a comfortable line length. */
export function Text({ children }: { children: ReactNode }) {
  return <p className="max-w-[72ch]">{children}</p>;
}

export function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="max-w-[72ch] list-disc space-y-1.5 pl-5 marker:text-ink-faint">
      {items.map((item, i) => <li key={i}>{item}</li>)}
    </ul>
  );
}
