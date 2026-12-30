"use client";
/** Recording a delivery, in three steps: type what was counted, see what it changes, then save it. Only the receiver may do this. */
import { useState } from "react";
import { PersonCard } from "@/components/person-card";
import { Caution, Problem } from "@/components/notice";
import { ApiError, messageOf, postJson } from "@/lib/client/api";
import { emptyDraft, readDraft, todayInIndia, type DeliveryErrors } from "@/lib/client/delivery";
import type { DeliveryInput, DeliveryPreview, DeliveryResult, OrderView } from "@/lib/views";
import { DeliveryForm } from "./delivery-form";
import { DeliveryPreviewStep } from "./delivery-preview";
import { DeliveryResultStep } from "./delivery-result";

interface DeliveryCardProps {
  order: OrderView;
  /** The invoice the visitor came from, if any. */
  invoiceId: string | null;
  onSaved: (order: OrderView) => void;
  /** Called when the order turned out to be older than the server's. */
  onStale: () => void;
}

interface Checked {
  delivery: DeliveryInput;
  preview: DeliveryPreview;
  /** Why the server refused to save the previous preview. */
  refused: string | null;
}

export function DeliveryCard({ order, invoiceId, onSaved, onStale }: DeliveryCardProps) {
  const [today] = useState(todayInIndia);
  const [draft, setDraft] = useState(() => emptyDraft(order, today));
  const [errors, setErrors] = useState<DeliveryErrors>({});
  const [checked, setChecked] = useState<Checked | null>(null);
  const [saved, setSaved] = useState<{ result: DeliveryResult; preview: DeliveryPreview } | null>(null);
  /** True when the form comes back after a preview or a saved delivery, so the keyboard should follow it. */
  const [isBack, setIsBack] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** The server refused what was typed, for example a challan that was recorded before. */
  const [refusal, setRefusal] = useState<string | null>(null);

  const isAllHere = order.lines.every((line) => line.accepted >= line.qty);
  if (isAllHere && !saved) return null;

  async function attempt(work: () => Promise<void>) {
    setIsBusy(true);
    setProblem(null);
    setRefusal(null);
    await work().catch((error) => (error instanceof ApiError && error.status === 400 ? setRefusal : setProblem)(messageOf(error)));
    setIsBusy(false);
  }

  async function check(delivery: DeliveryInput, refused: string | null = null) {
    const preview = await postJson<DeliveryPreview>("/api/receipts/preview", delivery);
    setChecked({ delivery, preview, refused });
  }

  function checkForm() {
    const read = readDraft(draft, order, today);
    setErrors(read.errors);
    if (Object.keys(read.errors).length === 0) attempt(() => check(read.delivery));
  }

  async function save({ delivery, preview }: Checked) {
    try {
      const result = await postJson<DeliveryResult>("/api/receipts", { ...delivery, token: preview.token });
      setSaved({ result, preview });
      onSaved(result.order);
    } catch (error) {
      // Something else changed since the preview, so what the person agreed to is no longer true. Show the new result first.
      if (!(error instanceof ApiError && error.status === 409)) throw error;
      onStale();
      await check(delivery, error.message);
    }
  }

  function backToForm() {
    setIsBack(true);
    setChecked(null);
    setSaved(null);
  }

  function startAgain() {
    setDraft(emptyDraft(order, today));
    backToForm();
  }

  return (
    <PersonCard person={order.receiver}>
      {saved ? (
        <DeliveryResultStep {...saved} invoiceId={invoiceId} onAnother={isAllHere ? null : startAgain} />
      ) : checked ? (
        <DeliveryPreviewStep key={checked.preview.token} {...checked} order={order} isSaving={isBusy}
          onSave={() => attempt(() => save(checked))} onBack={backToForm} />
      ) : (
        <DeliveryForm order={order} today={today} draft={draft} errors={errors} takesFocus={isBack} isChecking={isBusy} onChange={setDraft} onCheck={checkForm} />
      )}
      <div role="alert" className="not-empty:mt-4">{refusal && <Caution>{refusal}</Caution>}</div>
      {problem && <div className="mt-4"><Problem message={problem} /></div>}
      <p className="mt-4 text-xs text-ink-soft">You are standing in for {order.receiver.name}. Only the receiver can say that goods arrived.</p>
    </PersonCard>
  );
}
