/** The seven steps every invoice goes through, and the outcomes they can end in. */
import { Status, type StatusKind } from "@/components/status";
import { WAITING_STAGES } from "@/lib/client/stages";
import type { StageKey } from "@/lib/types";

const WHAT_HAPPENS: Record<StageKey, string> = {
  receive: "Checks the file's type, size and pages, takes a fingerprint of it, and pulls out the PDF's own text.",
  read: "Claude returns each field with the words it copied. This is the only step that always uses AI.",
  check_reading: "Checks that the sums add up and that the copied words are really in the PDF. A scan has no text to compare with, so Claude reads it a second time and the two readings must agree.",
  vendor: "Is this supplier approved? Are the tax number, GST type and rate right? Have we had this invoice before?",
  match: "Finds the purchase order, then compares price, quantity received and money left on the order.",
  payment: "Compares the bank account with our record, and applies the sign-off and age limits if the policy sets them.",
  decide: "Gives one outcome, and one question to one person if something is wrong.",
};

const OUTCOMES: [StatusKind, string][] = [
  ["approved", "Every check passed, or a person settled the ones that didn't."],
  ["held", "Something doesn't match our records, such as goods that haven't arrived."],
  ["needs_review", "A person has to confirm something before the invoice can go on."],
  ["blocked", "We already have this exact invoice."],
  ["rejected", "A person turned it down."],
  ["could_not_finish", "The system failed. This says nothing about the invoice, and nothing is approved."],
];

export function SevenSteps() {
  return (
    <>
      <ol className="divide-y divide-rule border-y border-rule">
        {WAITING_STAGES.map(({ key, name }, i) => (
          <li key={key} className="grid gap-x-8 gap-y-1 py-3 md:grid-cols-[13rem_1fr]">
            <span className="flex gap-2.5 font-medium"><span className="tabular-nums text-ink-faint">{i + 1}</span>{name}</span>
            <span className="max-w-[72ch]">{WHAT_HAPPENS[key]}</span>
          </li>
        ))}
      </ol>
      <p className="max-w-[72ch]">
        When a person answers, or a delivery is recorded, steps 3 to 7 run again on the saved reading. That uses no AI and costs nothing.
      </p>
      <dl className="grid gap-x-8 gap-y-3 pt-2 sm:grid-cols-[13rem_1fr]">
        {OUTCOMES.map(([kind, meaning]) => (
          <div key={kind} className="contents">
            <dt className="-mb-2 sm:mb-0"><Status kind={kind} /></dt>
            <dd>{meaning}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
