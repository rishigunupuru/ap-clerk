/** A person's first letter in a circle, and the same with the name beside it. */
import type { PersonView } from "@/lib/views";

export function Avatar({ name, size = "normal" }: { name: string; size?: "small" | "normal" }) {
  return (
    <span aria-hidden="true" className={`inline-grid shrink-0 place-items-center rounded-full bg-accent-fill/60 font-semibold text-accent-deep ${size === "small" ? "size-5 text-[0.625rem]" : "size-6 text-2xs"}`}>
      {name[0]}
    </span>
  );
}

/** Null means that nobody has to act. */
export function PersonName({ person, showTitle = false }: { person: Pick<PersonView, "name" | "title"> | null; showTitle?: boolean }) {
  if (!person) return <span className="text-ink-faint">No one</span>;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Avatar name={person.name} size="small" />
      <span>{person.name}{showTitle && <span className="ml-1.5 text-xs text-ink-faint">{person.title}</span>}</span>
    </span>
  );
}
