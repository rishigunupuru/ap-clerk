/** The split of work in three lines: Claude reads, fixed rules decide, people answer. */
import Link from "next/link";
import { Icon, type IconName } from "@/components/icons";
import { Card, CardHeader } from "@/components/ui/card";

const PARTS: { icon: IconName; who: string; what: string }[] = [
  { icon: "scan", who: "The AI reads.", what: "It copies the invoice and never sees our records." },
  { icon: "rules", who: "Fixed rules decide.", what: "The same facts always give the same answer." },
  { icon: "person", who: "People answer.", what: "Each question goes to the right person. Some need two." },
];

export function WhoDecidesWhat() {
  return (
    <Card>
      <CardHeader title="Who decides what" end={<Link href="/how-it-works" className="inline-block py-1 font-medium text-accent underline-offset-3 hover:underline">See the rules</Link>} />
      <ul className="grid gap-2.5 px-4 pb-4">
        {PARTS.map(({ icon, who, what }) => (
          <li key={who} className="grid grid-cols-[1rem_1fr] gap-2.5 text-ink-soft">
            <Icon name={icon} className="mt-0.5 text-ink-faint" />
            <span><b className="font-medium text-ink">{who}</b> {what}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
