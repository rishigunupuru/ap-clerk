"use client";
/** Step 1 of recording a delivery: the supplier's claim and our own count, side by side. Only our count decides. */
import { useId, useRef, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { DecisionCard } from "@/components/ui/card";
import { TextInput } from "@/components/ui/field";
import { parseQuantity, type DeliveryErrors, type LineDraft } from "@/lib/client/delivery";
import { focusOnMount } from "@/lib/client/focus";
import { countOf, number } from "@/lib/rules/words";
import type { OrderView } from "@/lib/views";
import type { useDelivery } from "./use-delivery";
import { personInWords, unitName, type OrderLine } from "./words";

interface DeliveryFormProps {
  order: OrderView;
  delivery: ReturnType<typeof useDelivery>;
  /** What waits for this delivery, e.g. "₹10,08,000". */
  waiting: string | null;
  /** True when the form comes back after a preview, so the keyboard follows it. */
  takesFocus: boolean;
}

export function DeliveryForm({ order, delivery, waiting, takesFocus }: DeliveryFormProps) {
  const { today, draft, errors, isBusy, problem, changeDraft, check } = delivery;
  const { receiver } = order;
  const form = useRef<HTMLFormElement>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    flushSync(check);
    form.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
  }

  function changeLine(lineNo: number, change: Partial<LineDraft>) {
    changeDraft({ ...draft, lines: draft.lines.map((line) => (line.lineNo === lineNo ? { ...line, ...change } : line)) });
  }

  return (
    <div ref={takesFocus ? focusOnMount : null} tabIndex={-1} className="outline-none">
      <DecisionCard tone="held" icon="package" strip={`For ${personInWords(receiver)}`} stripEnd={waiting && `${waiting} waiting`} title="Record a delivery">
        <p className="mt-1 text-ink-soft">The challan is only the supplier&apos;s claim. Count the {unitName(order.lines)} yourself: invoices are approved on your count.</p>
        <form ref={form} onSubmit={submit} noValidate className="mt-4 grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <TextInput label="Challan number" maxLength={40} autoComplete="off" value={draft.challanNo} onChange={(event) => changeDraft({ ...draft, challanNo: event.target.value })} />
            <TextInput label="Arrived on" type="date" max={today} error={errors.receivedOn} value={draft.receivedOn} onChange={(event) => changeDraft({ ...draft, receivedOn: event.target.value })} />
          </div>
          {draft.lines.map((line) => (
            <LineFields key={line.lineNo} line={line} poLine={order.lines.find(({ lineNo }) => lineNo === line.lineNo)!} errors={errors} onChange={(change) => changeLine(line.lineNo, change)} />
          ))}
          {problem && <Banner kind="attention">{problem}</Banner>}
          <Button type="submit" tone="primary" size="large" loading={isBusy}>Check what this changes</Button>
        </form>
        <p className="mt-2 text-xs text-ink-faint">You are standing in for {receiver.name}. Only the receiver can say that goods arrived.</p>
      </DecisionCard>
    </div>
  );
}

interface LineFieldsProps {
  line: LineDraft;
  poLine: OrderLine;
  errors: DeliveryErrors;
  onChange: (change: Partial<LineDraft>) => void;
}

/** One item, written like a small sum: counted, minus rejected, is accepted. */
function LineFields({ line, poLine, errors, onChange }: LineFieldsProps) {
  const says = parseQuantity(line.challanSays);
  const counted = parseQuantity(line.counted);
  const accepted = counted === null ? null : counted - (parseQuantity(line.rejected) ?? 0);
  const difference = says && counted ? counted - says : 0;
  return (
    <fieldset className="min-w-0 rounded-md border border-rule">
      <legend className="float-left w-full border-b border-rule px-3 py-2 font-medium">{poLine.description}</legend>
      <div className="clear-both grid gap-2 px-3 py-2.5">
        <Quantity label="Challan says" note="Their claim" error={errors[`challanSays-${line.lineNo}`]} value={line.challanSays} onChange={(challanSays) => onChange({ challanSays })} />
        <Quantity label="You counted" note="Everything that arrived" isMain error={errors[`counted-${line.lineNo}`]} value={line.counted} onChange={(value) => onChange({ counted: value })} />
        <Quantity label="Rejected" note="Damaged or wrong" error={errors[`rejected-${line.lineNo}`]} value={line.rejected} onChange={(rejected) => onChange({ rejected })} />
      </div>
      <p className="flex justify-between border-t border-rule bg-sunken py-2 pr-6 pl-3 font-medium last:rounded-b-md">
        <span>Accepted</span><output className="tabular-nums">{accepted === null || !(accepted >= 0) ? <span className="font-normal text-ink-faint">Not counted yet</span> : number(accepted)}</output>
      </p>
      <p role="status" className="px-3 text-xs text-ink-soft not-empty:border-t not-empty:border-rule not-empty:py-2">
        {difference !== 0 && !Number.isNaN(difference) && `${countOf(Math.abs(difference), poLine)} ${difference < 0 ? "fewer" : "more"} than the challan says. Only your count is used.`}
      </p>
    </fieldset>
  );
}

interface QuantityProps {
  label: string;
  note: string;
  value: string;
  error?: string;
  isMain?: boolean;
  onChange: (value: string) => void;
}

/** A label on the left and a number on the right, so the numbers stand under each other. */
function Quantity({ label, note, value, error, isMain = false, onChange }: QuantityProps) {
  const id = useId();
  return (
    <div className="grid grid-cols-[1fr_7.5rem] items-center gap-x-3 gap-y-1">
      <label htmlFor={id}><span className="block font-medium">{label}</span><span className="block text-xs text-ink-faint">{note}</span></label>
      <input id={id} inputMode="numeric" autoComplete="off" maxLength={12} value={value} onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined}
        className={`h-9 w-full rounded-md border bg-sheet px-3 text-right tabular-nums hover:border-ink-faint focus-visible:border-accent focus-visible:outline-offset-0 max-lg:h-10 max-lg:text-lg ${error ? "border-problem-dot" : isMain ? "border-accent" : "border-control"}`} />
      {error && <p id={`${id}-error`} className="col-span-2 text-xs text-problem">{error}</p>}
    </div>
  );
}
