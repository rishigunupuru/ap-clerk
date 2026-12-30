/** The principle behind the app: who reads, who decides, and who owns the judgement. */
import { Icon, type IconName } from "@/components/icons";
import { RULES } from "@/lib/rules/catalog";

const PARTS: { icon: IconName; who: string; does: string; never: string }[] = [
  {
    icon: "scan", who: "Claude reads",
    does: "It copies each field off the page, with the exact words it came from.",
    never: "It never sees our orders, deliveries or bank records. It has no tools, so it can't approve, change or send anything.",
  },
  {
    icon: "rules", who: "Fixed rules decide",
    does: `${RULES.length} rules in ordinary code compare the invoice with our records. The same facts always give the same answer.`,
    never: "They never guess. When something is unclear, they stop and ask.",
  },
  {
    icon: "person", who: "People answer, and people pay",
    does: "Each question goes to the person whose job it is, and some answers need a second person. People also release the money, outside this app.",
    never: "Nobody can approve an exact duplicate, and only the receiver can say that goods arrived.",
  },
];

export function Principle() {
  return (
    <ul className="grid divide-rule max-md:divide-y md:grid-cols-3 md:divide-x">
      {PARTS.map(({ icon, who, does, never }) => (
        <li key={who} className="p-4">
          <h3 className="flex gap-2 font-semibold"><Icon name={icon} className="mt-0.5 text-ink-soft" />{who}</h3>
          <p className="mt-2">{does}</p>
          <p className="mt-2 text-ink-soft">{never}</p>
        </li>
      ))}
    </ul>
  );
}
