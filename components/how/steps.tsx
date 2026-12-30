/** The seven steps every invoice goes through, and the outcomes they can end in. */
import { StatusPill, type StatusKind } from "@/components/ui/status-pill";
import { Row, Table, Td, Th } from "@/components/ui/table";
import { WAITING_STAGES } from "@/lib/client/stages";
import type { StageKey } from "@/lib/types";

const STEPS: Record<StageKey, { does: string; ai: string }> = {
  receive: { ai: "No", does: "Checks the file's type, size and pages, takes a fingerprint of it, and pulls out the PDF's own text." },
  read: { ai: "Yes", does: "Claude returns each field with the words it copied. It doesn't see our records." },
  check_reading: { ai: "Scans only", does: "Checks that the sums add up and that the copied words are in the PDF. A scan has no text to compare with, so a second Claude model reads it again. Both must agree on the number, date, tax number, PO number, bank account and totals." },
  vendor: { ai: "No", does: "Is the supplier approved? Are the tax number, GST type and rate right? Have we had this invoice before?" },
  match: { ai: "No", does: "Finds the purchase order. Then compares the price, the quantity received and the money left on the order." },
  payment: { ai: "No", does: "Compares the bank account with our record. Applies the sign-off and age limits, if the policy sets them." },
  decide: { ai: "No", does: "Gives one outcome. If something is wrong, it asks the right person one question. Some answers need a second person." },
};

export function SevenSteps() {
  return (
    <Table label="The seven steps" head={<><Th className="w-[30%]">Step</Th><Th>What happens</Th><Th>Uses AI</Th></>}>
      {WAITING_STAGES.map(({ key, name }, i) => (
        <Row key={key}>
          <Td className="font-medium"><span className="mr-2.5 inline-block w-2 text-ink-faint tabular-nums">{i + 1}</span>{name}</Td>
          <Td wide className="text-ink-soft max-md:order-last">{STEPS[key].does}</Td>
          <Td label="AI" className={`md:whitespace-nowrap ${STEPS[key].ai === "No" ? "text-ink-faint" : "font-medium text-accent"}`}>{STEPS[key].ai}</Td>
        </Row>
      ))}
    </Table>
  );
}

const OUTCOMES: { kind: StatusKind; meaning: string }[] = [
  { kind: "approved", meaning: "Every check passed, or a person settled the ones that didn't. It is approved for payment, not paid." },
  { kind: "needs_review", meaning: "A person has to confirm something before the invoice can go on." },
  { kind: "held", meaning: "Something doesn't match our records, such as goods that haven't arrived." },
  { kind: "blocked", meaning: "We already have this exact invoice. Nobody can approve it." },
  { kind: "rejected", meaning: "A person turned it down, or the policy did." },
  { kind: "could_not_finish", meaning: "The system failed. This says nothing about the invoice, and nothing is approved." },
];

export function Outcomes() {
  return (
    <Table label="The outcomes" className="max-md:border-t max-md:border-rule" head={<><Th className="w-[30%]">Outcome</Th><Th>What it means</Th></>}>
      {OUTCOMES.map(({ kind, meaning }) => (
        <Row key={kind}><Td wide><StatusPill kind={kind} /></Td><Td wide className="text-ink-soft">{meaning}</Td></Row>
      ))}
    </Table>
  );
}
