"use client";
/** Two bars, by hand and with AP Clerk, for the numbers a visitor types in. */
import { useState } from "react";
import { BarRow } from "@/components/ui/bar-row";
import { Card, CardHeader } from "@/components/ui/card";
import { TextInput } from "@/components/ui/field";
import { count } from "@/lib/client/format";
import { inHours, MINUTES_ALWAYS, MINUTES_BY_HAND, MINUTES_PER_QUESTION, timeSaved } from "@/lib/time-saved";
import { ThisDemo } from "./this-demo";
import { WhereItComesFrom } from "./where-it-comes-from";

const INPUTS = [
  { key: "invoices", label: "Invoices a month", start: 1000, most: 1_000_000, hint: "An example. Type your own" },
  { key: "byHand", label: "Minutes by hand", start: MINUTES_BY_HAND, most: 120, hint: `Per invoice. The benchmark says ${MINUTES_BY_HAND}` },
  { key: "always", label: "Minutes still by hand", start: MINUTES_ALWAYS, most: 120, hint: `Payments and calls. Our assumption: ${MINUTES_ALWAYS}` },
  { key: "share", label: "Need an answer, %", start: 20, most: 100, hint: "Of all invoices. Our assumption: 20" },
  { key: "perQuestion", label: "Minutes per answer", start: MINUTES_PER_QUESTION, most: 120, hint: `Our assumption: ${MINUTES_PER_QUESTION}` },
] as const;
type Key = (typeof INPUTS)[number]["key"];

export function TimeSavedScreen() {
  const [typed, setTyped] = useState(() => Object.fromEntries(INPUTS.map(({ key, start }) => [key, String(start)])) as Record<Key, string>);
  const numbers = Object.fromEntries(INPUTS.map(({ key, most }) => [key, readNumber(typed[key], most)])) as Record<Key, number | null>;
  const { invoices, byHand, always, share, perQuestion } = numbers;
  const ready = invoices !== null && byHand !== null && always !== null && share !== null && perQuestion !== null;
  const answers = ready ? Math.round((invoices * share) / 100) : 0;
  const result = ready ? timeSaved(invoices, answers, byHand, perQuestion, always) : null;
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
            {ready && result ? (
              <>
                <p className="text-2xl font-semibold lg:text-4xl">Up to {inHours(result.saved)} saved a month</p>
                <p className="mt-1 mb-4 max-w-3xl text-ink-soft">
                  &ldquo;Up to&rdquo;, because the minutes by hand cover the whole payables job. AP Clerk does the reading, checking and routing.
                  Payments and calls from suppliers stay with people, and how long those take is our assumption.
                </p>
                <div className="grid gap-3">
                  <BarRow tall name="By hand" note={inHours(result.byHand)} total={longest} parts={[{ key: "hand", label: `${count(invoices, "invoice")}, ${count(byHand, "minute")} each`, value: result.byHand }]} empty="No time" />
                  <BarRow tall name="AP Clerk" note={inHours(result.withClerk)} total={longest} parts={[{ key: "clerk", label: "Payments, calls and answers", value: result.withClerk, tone: "approved" }]} empty="No time" />
                </div>
                <p className="mt-3 text-ink-soft sm:pl-30">With AP Clerk: {inHours(invoices * always)} for payments and calls, and {inHours(answers * perQuestion)} for {count(answers, "answer")}.</p>
              </>
            ) : <p className="text-ink-soft">Fill in all five numbers to see the result.</p>}
          </div>
        </Card>
        <ThisDemo byHand={byHand} always={always} perQuestion={perQuestion} />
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
