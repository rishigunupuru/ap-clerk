/** Step 2 of recording a delivery: what was typed, read back once more before it is saved. The preview itself is beside it. */
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { DecisionCard } from "@/components/ui/card";
import { KeyValues } from "@/components/ui/key-values";
import { formatDate } from "@/lib/client/format";
import { number } from "@/lib/rules/words";
import type { DeliveryInput, PersonView } from "@/lib/views";
import type { CheckedDelivery } from "./use-delivery";
import { personInWords, sum } from "./words";

interface DeliveryConfirmProps {
  checked: CheckedDelivery;
  receiver: PersonView;
  isSaving: boolean;
  problem: string | null;
  onSave: () => void;
  onBack: () => void;
}

export function DeliveryConfirm({ checked: { delivery, preview }, receiver, isSaving, problem, onSave, onBack }: DeliveryConfirmProps) {
  const { accepted, rejected, claimed } = totalsOf(delivery);
  return (
    <DecisionCard tone="accent" icon="package" strip={`For ${personInWords(receiver)}`} title="Is this what you counted?">
      <KeyValues className="mt-3" items={[
        { label: "Challan", value: delivery.challanNo ?? "None" },
        { label: "Arrived on", value: formatDate(delivery.receivedOn) },
        ...(claimed === null ? [] : [{ label: "Challan says", value: number(claimed) }]),
        { label: "Counted", value: number(accepted + rejected) },
        { label: "Rejected", value: number(rejected) },
        { label: "Accepted", value: number(accepted) },
      ]} />
      <div className="mt-3 grid gap-2">
        {preview.warnings.map((warning) => <Banner key={warning} kind="attention">{warning}</Banner>)}
        {problem && <Banner kind="problem">{problem}</Banner>}
        <Button tone="primary" size="large" loading={isSaving} onClick={onSave}>
          {accepted > 0 ? `Record ${number(accepted)} received` : "Record"}{rejected > 0 && `${accepted > 0 ? " and" : ""} ${number(rejected)} rejected`}
        </Button>
        <Button size="large" disabled={isSaving} onClick={onBack}>Change the numbers</Button>
      </div>
      <p className="mt-2 text-xs text-ink-faint">It is recorded in {receiver.name}&apos;s name. Every invoice on this order is then checked again.</p>
    </DecisionCard>
  );
}

/** `claimed` is null when no challan quantity was typed. */
export function totalsOf({ lines }: DeliveryInput) {
  const claims = lines.flatMap(({ challanQty }) => challanQty ?? []);
  return {
    accepted: sum(lines.map(({ acceptedQty }) => acceptedQty)),
    rejected: sum(lines.map(({ rejectedQty }) => rejectedQty)),
    claimed: claims.length === 0 ? null : sum(claims),
  };
}
