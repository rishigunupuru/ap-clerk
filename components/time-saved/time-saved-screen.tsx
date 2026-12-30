"use client";
/** Two bars, by hand and with AP Clerk, for the numbers a visitor types in. */
import { useState } from "react";
import { BarRow } from "@/components/ui/bar-row";
import { Card, CardHeader } from "@/components/ui/card";
import { TextInput } from "@/components/ui/field";
import { inHours, MINUTES_ALWAYS, MINUTES_BY_HAND, MINUTES_PER_QUESTION, timeSaved } from "@/lib/time-saved";
import { ThisDemo } from "./this-demo";
import { WhereItComesFrom } from "./where-it-comes-from";

const INPUTS = [
  { key: "invoices", label: "Invoices a month", start: 1000, most: 1_000_000, hint: "An example. Type your own" },
  { key: "byHand", label: "Minutes by hand", start: MINUTES_BY_HAND, most: 120, hint: "Per invoice, from the benchmark" },
  { key: "always", label: "Minutes that stay", start: MINUTES_ALWAYS, most: 120, hint: "On every invoice. Our assumption" },
  { key: "share", label: "Need a person, %", start: 20, most: 100, hint: "One in five. Our assumption" },
  { key: "perQuestion", label: "Minutes per question", start: MINUTES_PER_QUESTION, most: 120, hint: "To read and answer. Our assumption" },
] as const;
type Key = (typeof INPUTS)[number]["key"];

export function TimeSavedScreen() {
  const [typed, setTyped] = useState(() => Object.fromEntries(INPUTS.map(({ key, start }) => [key, String(start)])) as Record<Key, string>);
  const numbers = Object.fromEntries(INPUTS.map(({ key, most }) => [key, readNumber(typed[key], most)])) as Record<Key, number | null>;
  const { invoices, byHand, always, share, perQuestion } = numbers;
  const ready = invoices !== null && byHand !== null && always !== null && share !== null && perQuestion !== null;
  const result = ready ? timeSaved(invoices, Math.round((invoices * share) / 100), byHand, perQuestion, always) : null;
  const longest = result ? Math.max(result.byHand, result.withClerk, 1) : 1;

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="grid content-start gap-4">
        <Card>
          <CardHeader title="A month of invoices" end="An estimate" />
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 md:grid-cols-3 2xl:grid-cols-5">
            {INPUTS.map(({ key, label, hint, most }) => (
              <TextInput key={key} label={label} inputMode="decimal" className="tabular-nums" value={typed[key]} hint={hint}
                error={numbers[key] === null ? `Type a number up to ${most.toLocaleString("en-IN")}` : null}
                onChange={(event) => setTyped({ ...typed, [key]: event.target.value })} />
            ))}
          </div>
          <div aria-live="polite" className="mt-4 border-t border-rule p-4">
            {result ? (
              <>
                <p className="text-2xl font-semibold lg:text-4xl">Up to {inHours(result.saved)} saved a month</p>
                <p className="mt-1 mb-4 text-ink-soft">That is {result.percent}% of the time it takes by hand.</p>
                <div className="grid gap-3">
                  <BarRow tall name="By hand" note={inHours(result.byHand)} total={longest} parts={[{ key: "hand", label: "A person works on every invoice", value: result.byHand }]} empty="No time" />
                  <BarRow tall name="AP Clerk" note={inHours(result.withClerk)} total={longest} parts={[{ key: "clerk", label: "", value: result.withClerk, tone: "approved" }]} empty="No time" />
                </div>
                <p className="mt-3 text-ink-soft sm:pl-30">With AP Clerk, that time goes to payments, calls from suppliers and answering questions.</p>
              </>
            ) : <p className="text-ink-soft">Fill in all five numbers to see the result.</p>}
          </div>
        </Card>
        <ThisDemo />
      </div>
      <WhereItComesFrom />
    </div>
  );
}

/** Accepts "1,000" and "12.5". Null when it isn't a number in range. */
function readNumber(text: string, most: number): number | null {
  const value = Number(text.replaceAll(",", "").trim() || NaN);
  return Number.isFinite(value) && value >= 0 && value <= most ? value : null;
}
