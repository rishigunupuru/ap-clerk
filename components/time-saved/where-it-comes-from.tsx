/** What is measured, what is assumed and what this leaves out, so nobody has to guess. */
import { Card, CardHeader } from "@/components/ui/card";
import { INVOICES_PER_PERSON, MINUTES_ALWAYS, MINUTES_BY_HAND, MINUTES_PER_QUESTION, SOURCE } from "@/lib/time-saved";

export function WhereItComesFrom() {
  return (
    <Card className="self-start">
      <CardHeader title="Where the numbers come from" />
      <dl className="grid gap-4 px-4 pb-4">
        <div>
          <dt className="font-medium">Measured</dt>
          <dd className="mt-0.5 text-ink-soft">The seconds and the number of questions, from the invoices in this demo.</dd>
        </div>
        <div>
          <dt className="font-medium">From a benchmark</dt>
          <dd className="mt-0.5 text-ink-soft">
            One person handles {INVOICES_PER_PERSON.toLocaleString("en-IN")} invoices a year at the median company. In 2,000 working hours, that is about {MINUTES_BY_HAND} minutes each.
            Source: <a href={SOURCE.url} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2 hover:text-accent-deep">{SOURCE.text}</a>.
          </dd>
        </div>
        <div>
          <dt className="font-medium">Assumed</dt>
          <dd className="mt-0.5 text-ink-soft">2,000 working hours a year, {MINUTES_ALWAYS} minutes that stay with a person on every invoice, {MINUTES_PER_QUESTION} minutes for each answer, and one invoice in five needing one. Time these with a real team before relying on them.</dd>
        </div>
        <div>
          <dt className="font-medium">Why it says &ldquo;up to&rdquo;</dt>
          <dd className="mt-0.5 text-ink-soft">The {MINUTES_BY_HAND} minutes cover the whole payables job. AP Clerk does the reading, checking and routing. Payments and calls from suppliers stay with people, and we only guess how long those take.</dd>
        </div>
      </dl>
    </Card>
  );
}
