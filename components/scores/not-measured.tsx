/** Takes the place of the figures until they exist. It says what will be measured, and never shows a number that wasn't. */
import type { ReactNode } from "react";
import { Icon } from "@/components/icons";
import { Card } from "@/components/ui/card";

export function NotMeasured({ facts, children }: { facts: { label: string; value: string }[]; children: ReactNode }) {
  return (
    <Card>
      <div className="flex gap-3 border-b border-rule px-4 py-3.5">
        <Icon name="clock" size={18} className="mt-px text-ink-faint" />
        <div>
          <h3 className="text-base font-semibold">Not measured yet</h3>
          <p className="max-w-2xl text-ink-soft">{children}</p>
        </div>
      </div>
      <dl className="divide-y divide-rule">
        {facts.map(({ label, value }) => (
          <div key={label} className="grid gap-x-4 px-4 py-2.5 sm:grid-cols-[12rem_1fr]">
            <dt className="text-ink-faint">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
