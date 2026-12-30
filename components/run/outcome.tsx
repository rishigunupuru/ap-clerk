/** The outcome in one sentence, the invoice's four key facts, and what changed since the last check. */
import type { Ref } from "react";
import { Icon } from "@/components/icons";
import { Money } from "@/components/money";
import { Status, statusOf } from "@/components/status";
import { Words } from "@/components/words";
import type { RuleId } from "@/lib/types";
import type { RunDetail } from "@/lib/views";

export function Outcome({ run, headingRef }: { run: RunDetail; headingRef: Ref<HTMLHeadingElement> }) {
  const facts = [
    { label: "Supplier", value: run.vendor?.name ?? run.reading?.supplierName.value ?? "Not known" },
    { label: "Invoice", value: run.reading?.invoiceNumber.value ?? "No number" },
    { label: "Total", value: <Money paise={run.reading?.total.value ?? null} /> },
    { label: "Order", value: run.decision?.poNumber ?? "None yet" },
  ];
  return (
    <div>
      <Status kind={statusOf(run.state, run.outcome)} large />
      <h1 ref={headingRef} tabIndex={-1} className="mt-3 text-xl font-semibold tracking-tight outline-none"><Words>{run.sentence}</Words></h1>
      <WhatChanged run={run} />
      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
        {facts.map(({ label, value }) => (
          <div key={label}>
            <dt className="text-xs text-ink-soft">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Compares the last two checks of this invoice. */
function WhatChanged({ run }: { run: RunDetail }) {
  if (run.attempts.length < 2) return null;
  const [before, after] = run.attempts.slice(-2);
  const nameOf = (rule: RuleId) => run.decision?.checks.find((check) => check.rule === rule)?.name ?? rule;
  const cleared = before.failed.filter((rule) => !after.failed.includes(rule)).map(nameOf);
  const added = after.failed.filter((rule) => !before.failed.includes(rule)).map(nameOf);

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm">
      <b className="font-medium">What changed</b>
      <Status kind={before.outcome} />
      <Icon name="chevron-right" size={14} className="text-ink-faint" />
      <Status kind={after.outcome} />
      <span className="text-ink-soft">
        {after.trigger}.
        {cleared.length > 0 && ` No longer a problem: ${cleared.join(", ")}.`}
        {added.length > 0 && ` New problem: ${added.join(", ")}.`}
      </span>
    </div>
  );
}
