/** The four steps from pasted text to a live policy, and how far the current draft has come. */
import { Icon } from "@/components/icons";
import { Card, CardHeader } from "@/components/ui/card";
import { personFor } from "@/lib/people";
import type { PolicyVersionView } from "@/lib/views";

const STEPS = [
  { name: "Paste the policy", note: `${personFor("ap_reviewer").name} does this, in plain English.` },
  { name: "Sort every sentence", note: "Claude sorts them. Code checks that each number is in your text and within the limit." },
  { name: "Test on past invoices", note: "The rules run again with the new settings. No AI is used." },
  { name: `${personFor("finance_lead").name} approves it`, note: "Only then does it apply, and only to new checks." },
];

export function GoLiveSteps({ draft }: { draft: PolicyVersionView | null }) {
  const done = draft === null ? 0 : draft.tested ? 3 : 2;
  return (
    <Card>
      <CardHeader title="How a policy goes live" end={draft && `${done} of 4 steps done`} />
      <ol className="grid gap-3 border-t border-rule p-4">
        {STEPS.map(({ name, note }, i) => (
          <li key={name} aria-current={draft && i === done ? "step" : undefined} className="flex gap-2.5">
            {i < done
              ? <Icon name="check-circle" size={18} className="mt-px text-approved-dot" />
              : <span aria-hidden="true" className={`mt-px grid size-[18px] shrink-0 place-items-center rounded-full border text-2xs font-semibold ${draft && i === done ? "border-accent text-accent" : "border-control text-ink-soft"}`}>{i + 1}</span>}
            <div>
              <p className="font-medium">{name}{i < done && <span className="sr-only">, done</span>}</p>
              <p className="text-xs text-ink-faint">{note}</p>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
