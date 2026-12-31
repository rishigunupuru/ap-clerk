/** What an answer did: to the invoice it was about, and to any other invoice it settled at the same time. */
import Link from "next/link";
import type { IconName } from "@/components/icons";
import { NextSteps } from "@/components/run/next-steps";
import { ButtonLink } from "@/components/ui/button";
import { DecisionCard } from "@/components/ui/card";
import { STATUS, type StatusKind } from "@/components/ui/status-pill";
import { focusOnMount } from "@/lib/client/focus";
import { formatRupees } from "@/lib/money";
import { personFor } from "@/lib/people";
import type { Action } from "@/lib/types";
import type { ActionResult, RunDetail } from "@/lib/views";
import { outcomeWord } from "./changes";

interface AnswerResultProps {
  action: Action;
  result: ActionResult;
  /** Set when this answer was the end of an example, so the next one can be offered. */
  exampleKey: string | null;
}

export function AnswerResult({ action, result: { run, alsoChanged }, exampleKey }: AnswerResultProps) {
  const number = run.reading?.invoiceNumber.value ?? "This invoice";
  const outcome = run.outcome ?? "held";
  const { title, text } = whatItMeans(action, run);
  const openIt = <ButtonLink href={`/runs/${run.id}`} className={exampleKey ? "" : "mt-4 w-full"}>Open {number}</ButtonLink>;
  return (
    <div ref={focusOnMount} tabIndex={-1} className="outline-none">
      <DecisionCard tone={STATUS[outcome].tone} icon={ICONS[outcome] ?? "alert"} strip={`${number}: ${outcomeWord(outcome).toLowerCase()}`} stripEnd={formatRupees(run.reading?.total.value ?? 0)} title={title}>
        <p className="mt-1 text-ink-soft">{text}</p>
        {alsoChanged.length > 0 && (
          <ul className="mt-3 grid gap-1 border-t border-rule pt-3 text-ink-soft">
            {alsoChanged.map((other) => (
              <li key={other.runId}>
                <Link href={`/runs/${other.runId}`} className="font-medium text-accent underline-offset-3 hover:underline">{other.invoiceNumber ?? "Another invoice"}</Link>
                {other.before === other.after ? " was checked again." : ` was checked again and is now ${outcomeWord(other.after).toLowerCase()}.`}
              </li>
            ))}
          </ul>
        )}
        {exampleKey ? <NextSteps exampleKey={exampleKey} isApproved={false}>{openIt}</NextSteps> : openIt}
      </DecisionCard>
    </div>
  );
}

const ICONS: Partial<Record<StatusKind, IconName>> = { approved: "check-circle", rejected: "cross-circle", needs_review: "question" };

function whatItMeans(action: Action, run: RunDetail): { title: string; text: string } {
  const both = `${personFor("ap_reviewer").name} and ${personFor("finance_lead").name}`;
  const onFile = run.vendor?.bankAccountEnding;
  const invoiceSays = run.reading?.bankAccount.value?.slice(-4);
  if (run.outcome !== "approved" && run.outcome !== "rejected") return { title: "Your answer is recorded", text: `Something else is still open. ${run.sentence}` };
  switch (action.type) {
    case "bank_misprint": return { title: `Payment goes to the account ending ${onFile}`, text: `${both} agree to pay the account in our records, not the one on the invoice. A person still releases the payment.` };
    case "bank_genuine": return { title: `Our record now ends ${onFile}`, text: `${both} agree that the supplier changed banks. A person still releases the payment.` };
    case "reject": return { title: "Rejected as suspected fraud", text: `Nothing goes to the account ending ${invoiceSays}. Our record still ends ${onFile}.` };
    case "assign_delivery": return { title: `Delivery ${action.grn} came with this invoice`, text: "A person still releases the payment." };
    default: return { title: "Your answer is recorded", text: run.sentence };
  }
}
