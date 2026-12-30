"use client";
/** Step 1 of recording a delivery: the supplier's claim on one side, our own count on the other. */
import { useRef, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/button";
import { TextField } from "@/components/field";
import { parseQuantity, type DeliveryDraft, type DeliveryErrors, type LineDraft } from "@/lib/client/delivery";
import { focusOnMount } from "@/lib/client/focus";
import { countOf } from "@/lib/rules/words";
import type { OrderView } from "@/lib/views";

interface DeliveryFormProps {
  order: OrderView;
  today: string;
  draft: DeliveryDraft;
  errors: DeliveryErrors;
  takesFocus: boolean;
  isChecking: boolean;
  onChange: (draft: DeliveryDraft) => void;
  onCheck: () => void;
}

export function DeliveryForm({ order, today, draft, errors, takesFocus, isChecking, onChange, onCheck }: DeliveryFormProps) {
  const form = useRef<HTMLFormElement>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    flushSync(onCheck);
    form.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
  }

  function changeLine(lineNo: number, change: Partial<LineDraft>) {
    onChange({ ...draft, lines: draft.lines.map((line) => (line.lineNo === lineNo ? { ...line, ...change } : line)) });
  }

  return (
    <form ref={form} onSubmit={submit} noValidate>
      <h2 ref={takesFocus ? focusOnMount : null} tabIndex={-1} className="text-lg font-medium outline-none">What arrived for {order.number}?</h2>
      <p className="mt-1 mb-5 max-w-[60ch] text-sm text-ink-soft">The challan is the supplier&apos;s delivery note. It is a claim, not proof, so count the goods yourself.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Challan number" hint="Leave it empty if there was none." maxLength={40} value={draft.challanNo} onChange={(event) => onChange({ ...draft, challanNo: event.target.value })} />
        <TextField label="Day it arrived" type="date" max={today} error={errors.receivedOn} value={draft.receivedOn} onChange={(event) => onChange({ ...draft, receivedOn: event.target.value })} />
      </div>
      {draft.lines.map((line) => <LineFields key={line.lineNo} line={line} order={order} errors={errors} onChange={(change) => changeLine(line.lineNo, change)} />)}
      <Button type="submit" tone="main" busy={isChecking} className="mt-6">Check what this changes</Button>
    </form>
  );
}

interface LineFieldsProps {
  line: LineDraft;
  order: OrderView;
  errors: DeliveryErrors;
  onChange: (change: Partial<LineDraft>) => void;
}

function LineFields({ line, order, errors, onChange }: LineFieldsProps) {
  const poLine = order.lines.find((one) => one.lineNo === line.lineNo)!;
  const quantity = { inputMode: "decimal", maxLength: 12, autoComplete: "off", className: "text-right tabular-nums" } as const;
  return (
    <fieldset className="mt-5 border-t border-rule pt-4">
      <legend className="float-left mb-3 w-full text-sm font-medium">{poLine.description}</legend>
      <div className="clear-both grid grid-cols-3 gap-3 sm:gap-4">
        <TextField {...quantity} label="Challan says" hint="Their claim" error={errors[`challanSays-${line.lineNo}`]} value={line.challanSays} onChange={(event) => onChange({ challanSays: event.target.value })} />
        <TextField {...quantity} label="You counted" hint="Everything that arrived" error={errors[`counted-${line.lineNo}`]} value={line.counted} onChange={(event) => onChange({ counted: event.target.value })} />
        <TextField {...quantity} label="Rejected" hint="Damaged or wrong" error={errors[`rejected-${line.lineNo}`]} value={line.rejected} onChange={(event) => onChange({ rejected: event.target.value })} />
      </div>
      <p role="status" className="mt-2 text-sm text-ink-soft">{differenceFromChallan(line, poLine)}</p>
    </fieldset>
  );
}

/** Said at once when the count and the challan don't agree. */
function differenceFromChallan(line: LineDraft, poLine: OrderView["lines"][number]): string | null {
  const says = parseQuantity(line.challanSays);
  const counted = parseQuantity(line.counted);
  if (!says || !counted || says === counted) return null;
  return `That is ${countOf(Math.abs(says - counted), poLine)} ${counted < says ? "fewer" : "more"} than the challan says. Only what you counted is used.`;
}
