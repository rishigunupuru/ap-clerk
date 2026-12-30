/** The principle behind the app: who reads, who decides, and who owns the judgement. */
import { RULES } from "@/lib/rules/catalog";

const PARTS = [
  {
    who: "Claude reads",
    does: "It copies the fields off the page, each with the exact words it came from.",
    never: "It never sees our orders, deliveries or bank records. It has no tools, so it can't approve, change or send anything.",
  },
  {
    who: "Fixed rules decide",
    does: `${RULES.length} checks in plain code compare the invoice with our records. The same facts always give the same answer.`,
    never: "They never guess. When something is unclear, they stop and ask.",
  },
  {
    who: "People own the judgement and the payment",
    does: "They answer one question at a time, each put to the person whose job it is. A person releases the money, outside this app.",
    never: "They can't approve an exact duplicate, and only the receiver can say that goods arrived.",
  },
];

export function WhoDoesWhat() {
  return (
    <dl className="divide-y divide-rule border-y border-rule">
      {PARTS.map(({ who, does, never }) => (
        <div key={who} className="grid gap-x-8 gap-y-1 py-4 md:grid-cols-[13rem_1fr_1fr]">
          <dt className="font-medium">{who}</dt>
          <dd>{does}</dd>
          <dd className="text-ink-soft">{never}</dd>
        </div>
      ))}
    </dl>
  );
}
