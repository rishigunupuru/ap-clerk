/**
 * A card with the name of the person who has to act on its tab, like an index card.
 * For a decision that needs two people, the first person's tab stays visible behind it.
 */
import type { ReactNode } from "react";
import { Icon } from "./icons";
import type { PersonView } from "@/lib/views";

interface PersonCardProps {
  person: PersonView;
  /** The person who already agreed, when a second one is needed. */
  first?: PersonView;
  children: ReactNode;
}

export function PersonCard({ person, first, children }: PersonCardProps) {
  return (
    <section aria-label={`For ${person.name}, ${person.title}`}>
      <div className="flex flex-wrap gap-1 px-3 text-sm font-medium">
        {first && (
          <span className="flex items-center gap-1.5 rounded-t border border-b-0 border-rule-strong bg-sheet px-3 py-1.5 text-ink-soft">
            <Icon name="check-circle" className="text-approved" /> {first.name} agreed
          </span>
        )}
        <span className="flex items-center gap-1.5 rounded-t bg-accent px-3 py-1.5 text-sheet">
          <Icon name="person" /> {first ? "" : "For "}{person.name}, {person.title}
        </span>
      </div>
      <div className="rounded border border-accent bg-sheet p-4 sm:p-6">{children}</div>
    </section>
  );
}
