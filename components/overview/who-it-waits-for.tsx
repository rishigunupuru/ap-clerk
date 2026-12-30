/** Who has to act next, with how many invoices and how much money wait for each person. */
import { Avatar } from "@/components/ui/avatar";
import { Card, CardHeader } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { Skeleton } from "@/components/ui/skeleton";
import type { DashboardView } from "@/lib/views";

export function WhoItWaitsFor({ needsPerson }: { needsPerson: DashboardView["needsPerson"] | null }) {
  return (
    <Card>
      <CardHeader title="Who it waits for" />
      <ul className="px-4 pb-3">
        {!needsPerson && ["w-full", "w-5/6", "w-3/4"].map((width) => <li key={width} aria-hidden="true" className="py-1.25"><Skeleton className={width} /></li>)}
        {needsPerson?.people.length === 0 && <li className="pb-1 text-ink-soft">No one. Nothing is waiting.</li>}
        {needsPerson?.people.map(({ person, count, amount }) => (
          <li key={person.id} className="grid grid-cols-[1.25rem_1fr_1rem_auto] items-center gap-2 py-1.25">
            <Avatar name={person.name} size="small" />
            <span>{person.name} <span className="ml-0.5 text-xs text-ink-faint">{person.title}</span></span>
            <span className="text-right text-ink-faint tabular-nums">{count}<span className="sr-only"> {count === 1 ? "invoice" : "invoices"}</span></span>
            <span className="min-w-19 text-right font-medium"><Money paise={amount} /></span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
