"use client";
/** Recording a delivery in three steps: type what was counted, see what it changes, save it. The screens only draw what this hook knows. */
import { useState } from "react";
import { ApiError, messageOf, postJson } from "@/lib/client/api";
import { emptyDraft, readDraft, todayInIndia, type DeliveryDraft, type DeliveryErrors } from "@/lib/client/delivery";
import type { DeliveryInput, DeliveryPreview, DeliveryResult, OrderView } from "@/lib/views";
import { lastDelivery, rememberDelivery } from "./last-delivery";

/** What was typed, and what the server says it would change. Nothing is saved at this point. */
export interface CheckedDelivery {
  delivery: DeliveryInput;
  preview: DeliveryPreview;
  /** True when the order changed after an earlier preview, so this is a new one. */
  isRefreshed: boolean;
}

interface Options {
  onSaved: (order: OrderView) => void;
  /** Called when the order on screen turned out to be older than the server's. */
  onStale: () => void;
}

export function useDelivery(order: OrderView, { onSaved, onStale }: Options) {
  const [today] = useState(todayInIndia);
  /** Null until something is typed. */
  const [typed, setTyped] = useState<DeliveryDraft | null>(null);
  const [errors, setErrors] = useState<DeliveryErrors>({});
  const [checked, setChecked] = useState<CheckedDelivery | null>(null);
  const [savedNow, setSavedNow] = useState(false);
  /** True after "Change the numbers", so the keyboard returns to the form. */
  const [isBack, setIsBack] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const draft = typed ?? emptyDraft(order, today);

  async function attempt(work: () => Promise<void>) {
    setIsBusy(true);
    setProblem(null);
    await work().catch((error) => setProblem(messageOf(error)));
    setIsBusy(false);
  }

  async function preview(delivery: DeliveryInput, isRefreshed: boolean) {
    setChecked({ delivery, isRefreshed, preview: await postJson<DeliveryPreview>("/api/receipts/preview", delivery) });
  }

  function backToForm() {
    setChecked(null);
    setProblem(null);
    setIsBack(true);
  }

  /** Step 1 to 2. */
  function check() {
    const read = readDraft(draft, order, today);
    setErrors(read.errors);
    if (Object.keys(read.errors).length === 0) attempt(() => preview(read.delivery, false));
  }

  /** Step 2 to 3. */
  function save({ delivery, preview: { token } }: CheckedDelivery) {
    return attempt(async () => {
      try {
        const result = await postJson<DeliveryResult>("/api/receipts", { ...delivery, token });
        rememberDelivery(result);
        setSavedNow(true);
        setChecked(null);
        setTyped(null);
        setIsBack(false);
        onSaved(result.order);
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 409)) throw error;
        // Something changed since the preview, so what the person agreed to is no longer true. Show the new result first.
        onStale();
        await preview(delivery, true).catch((refusal) => {
          backToForm();
          throw new Error(`This order changed after you checked it, so nothing was saved. ${messageOf(refusal)}`);
        });
      }
    });
  }

  return {
    today, draft, errors, checked, isBack, isBusy, problem, check, save, backToForm,
    changeDraft: setTyped,
    /** The last delivery on this order that this browser recorded, also after a look at another page. */
    saved: lastDelivery(order),
    /** True right after saving, so the change is shown as it happens. */
    savedNow,
  };
}
