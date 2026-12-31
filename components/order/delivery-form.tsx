"use client";
/** Step 1 of recording a delivery: the supplier's claim and our own count, side by side. Only our count decides. */
import { useEffect, useId, useState, type FormEvent } from "react";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { DecisionCard } from "@/components/ui/card";
import { TextInput } from "@/components/ui/field";
import { isDeliveryExample, parseQuantity, type DeliveryErrors, type LineDraft } from "@/lib/client/delivery";
import { focusFirstError, focusOnMount } from "@/lib/client/focus";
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

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    focusFirstError(event.currentTarget, check);
  }

  function changeLine(lineNo: number, change: Partial<LineDraft>) {
    changeDraft({ ...draft, lines: draft.lines.map((line) => (line.lineNo === lineNo ? { ...line, ...change } : line)) });
  }

  return (
    <div ref={takesFocus ? focusOnMount : null} tabIndex={-1} className="outline-none">
      <DecisionCard tone="held" icon="package" strip={`For ${personInWords(receiver)}`} stripEnd={waiting && `${waiting} waiting`} title="Record a delivery">
        <p className="mt-1 text-ink-soft">The delivery note (challan) is only the supplier&apos;s claim. Count the {unitName(order.lines)} yourself: invoices are approved on your count.</p>
        <form onSubmit={submit} noValidate className="mt-4 grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <TextInput label="Challan number" maxLength={40} autoComplete="off" value={draft.challanNo} onChange={(event) => changeDraft({ ...draft, challanNo: event.target.value })} />
            <TextInput label="Arrived on" type="date" min={order.createdOn} max={today} error={errors.receivedOn} value={draft.receivedOn} onChange={(event) => changeDraft({ ...draft, receivedOn: event.target.value })} />
          </div>
          {draft.lines.map((line) => (
            <LineFields key={line.lineNo} line={line} poLine={order.lines.find(({ lineNo }) => lineNo === line.lineNo)!} errors={errors} isExample={isDeliveryExample(order)} onChange={(change) => changeLine(line.lineNo, change)} />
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
  isExample: boolean;
  onChange: (change: Partial<LineDraft>) => void;
}

const PAUSE_MS = 800;

/** One item, written like a small sum: counted, minus rejected, is accepted. */
function LineFields({ line, poLine, errors, isExample, onChange }: LineFieldsProps) {
  const says = parseQuantity(line.challanSays);
  const counted = parseQuantity(line.counted);
  const rejected = parseQuantity(line.rejected) ?? 0;
  const accepted = counted === null ? null : counted - rejected;
  const difference = (says && counted && counted - says) || 0;

  // Typing 9,800 passes through 9, 98 and 980. The difference is only shown and read out after a pause, or when the field is left.
  const [settled, setSettled] = useState(difference);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(difference), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [difference]);

  return (
    <fieldset onBlur={() => setSettled(difference)} className="min-w-0 rounded-md border border-rule">
      <legend className="float-left w-full border-b border-rule px-3 py-2 font-medium">{poLine.description}</legend>
      <div className="clear-both grid gap-2 px-3 py-2.5">
        <Quantity label="Challan says" note="Their claim" error={errors[`challanSays-${line.lineNo}`]} value={line.challanSays} onChange={(challanSays) => onChange({ challanSays })} />
        <Quantity label="You counted" note="Everything that arrived" isMain hint={isExample ? "Try 10,000. Or try 6,000 to see what happens when only part of it arrives." : undefined} error={errors[`counted-${line.lineNo}`]} value={line.counted} onChange={(value) => onChange({ counted: value })} />
        <Quantity label="Rejected" note="Damaged or wrong" error={errors[`rejected-${line.lineNo}`]} value={line.rejected} onChange={(rejected) => onChange({ rejected })} />
      </div>
      <p className="flex justify-between border-t border-rule bg-sunken py-2 pr-6 pl-3 font-medium last:rounded-b-md">
        <span>Accepted</span><output aria-live="off" className="tabular-nums">{accepted === null || !(accepted >= 0) ? <span className="font-normal text-ink-faint">Not counted yet</span> : number(accepted)}</output>
      </p>
      {says !== null && (
        // Always two lines high, so the button below doesn't move away from a click when the difference appears.
        <p className="min-h-12.25 border-t border-rule px-3 py-2 text-xs text-ink-soft">
          <span role="status">{settled === difference && difference !== 0 && `${countOf(Math.abs(difference), poLine)} ${difference < 0 ? "fewer" : "more"} than the challan says. `}</span>
          {rejected > 0 ? "Only what you accept is used." : "Only your count is used."}
        </p>
      )}
    </fieldset>
  );
}

interface QuantityProps {
  label: string;
  note: string;
  value: string;
  error?: string;
  hint?: string;
  isMain?: boolean;
  onChange: (value: string) => void;
}

/** A label on the left and a number on the right, so the numbers stand under each other. */
function Quantity({ label, note, value, error, hint, isMain = false, onChange }: QuantityProps) {
  const id = useId();
  return (
    <div className="grid grid-cols-[1fr_7.5rem] items-center gap-x-3 gap-y-1">
      <label htmlFor={id}><span className="block font-medium">{label}</span><span className="block text-xs text-ink-faint">{note}</span></label>
      <input id={id} inputMode="numeric" autoComplete="off" maxLength={12} value={value} onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-help` : undefined}
        className={`h-9 w-full rounded-md border bg-sheet px-3 text-right tabular-nums hover:border-ink-faint focus-visible:border-accent focus-visible:outline-offset-0 max-lg:h-10 max-lg:text-lg ${error ? "border-problem-dot" : isMain ? "border-accent" : "border-control"}`} />
      {(error || hint) && <p id={`${id}-help`} className={`col-span-2 text-xs ${error ? "text-problem" : "text-ink-faint"}`}>{error ?? hint}</p>}
    </div>
  );
}
