"use client";
/** Before and after a delivery: two bars with the money, and a table with every invoice. Used for the preview and for what really happened. */
import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { BarRow } from "@/components/ui/bar-row";
import { Card, CardHeader } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { StatusPill } from "@/components/ui/status-pill";
import { Row, RowLink, Table, Td, Th } from "@/components/ui/table";
import { Words } from "@/components/words";
import { formatRupees } from "@/lib/money";
import { number } from "@/lib/rules/words";
import type { OrderView } from "@/lib/views";
import { outcomeWord, partsOf, totalsInWords, type Change } from "./changes";
import { capitalised, invoicesInWords, sum, unitName } from "./words";

interface ChangeCardProps {
  title: string;
  order: OrderView;
  changes: Change[];
  /** How much had arrived, for the words beside the bars: "Nothing received", "All received". */
  notes: { before: string; after: string };
  isPreview: boolean;
  /** Starts with everything as it was and then changes one invoice after another. */
  plays: boolean;
}

export function ChangeCard({ title, order, changes, notes, isPreview, plays }: ChangeCardProps) {
  const changedSoFar = useOneByOne(changes.length, plays);
  const shown = changes.map((change, i) => (i < changedSoFar ? change : { ...change, after: change.before, why: "Being checked again" }));
  const total = sum(changes.map((change) => change.total ?? 0));
  // One width for all rows, so the arrows stand under each other.
  const pair = `flex items-center gap-2 md:grid md:gap-x-3 ${changes.some(({ before }) => before === "needs_review") ? "md:grid-cols-[6.5rem_1rem_auto]" : "md:grid-cols-[4.5rem_1rem_auto]"}`;

  return (
    <Card className="overflow-hidden">
      <CardHeader title={title} end={`${invoicesInWords(changes.length)}, ${formatRupees(total)} with tax`} />
      <div className="grid gap-2 px-4 pb-4 max-sm:gap-4">
        <BarRow tall name={isPreview ? "Now" : "Before"} note={notes.before} total={total} parts={partsOf(shown, "before")} />
        <BarRow tall name={isPreview ? "After" : "Now"} note={notes.after} total={total} parts={partsOf(shown, "after")} />
      </div>
      <Table label={title}
        head={<>
          <Th>Invoice</Th><Th number>{capitalised(unitName(order.lines))}</Th><Th number>Amount</Th>
          <Th className="md:pl-6"><span className={pair}><span>{isPreview ? "Now" : "Before"}</span><span /><span>{isPreview ? "After" : "Now"}</span></span></Th>
          <Th>Why</Th>
        </>}
        foot={<>
          <Td>Total</Td>
          <Td number className="max-md:hidden">{number(sum(changes.map(({ quantity }) => quantity ?? 0)))}</Td>
          <Td number><Money paise={total} /></Td>
          <Td wide colSpan={2} className="max-md:font-normal md:pl-6">{totalsInWords(shown)}</Td>
        </>}>
        {shown.map((change) => <ChangeRow key={change.runId} change={change} isPreview={isPreview} pair={pair} />)}
      </Table>
    </Card>
  );
}

/** `pair` lays out both statuses in one cell, so that on a phone they stay on one line. */
function ChangeRow({ change, isPreview, pair }: { change: Change; isPreview: boolean; pair: string }) {
  const { runId, invoiceNumber, quantity, total, before, after, why } = change;
  return (
    <Row className="md:*:align-middle">
      <Td className="whitespace-nowrap"><RowLink href={`/runs/${runId}`}>{invoiceNumber}</RowLink></Td>
      <Td number className="max-md:hidden">{quantity === null ? "" : number(quantity)}</Td>
      <Td number className="font-medium"><Money paise={total} /></Td>
      <Td wide className="max-md:mt-1 md:pl-6">
        <span className={pair}>
          <span><StatusPill kind={before} /></span>
          <span className="text-ink-ghost"><Icon name="arrow-right" size={14} /><span className="sr-only"> becomes </span></span>
          <span><StatusPill kind={after} label={afterLabel(before, after, isPreview)} /></span>
        </span>
      </Td>
      <Td wide className="text-ink-soft"><Words>{why}</Words></Td>
    </Row>
  );
}

function afterLabel(before: Change["before"], after: Change["after"], isPreview: boolean): string {
  if (before === after) return `${isPreview ? "Stays" : "Still"} ${outcomeWord(after).toLowerCase()}`;
  return isPreview && after === "approved" ? "Would be approved" : outcomeWord(after);
}

const WAIT_MS = 800;
const STEP_MS = 400;

/** Counts from 0 to `length`, one step at a time. At once when it doesn't play or when the visitor prefers less motion. */
function useOneByOne(length: number, plays: boolean): number {
  const [isAnimated] = useState(() => plays && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [done, setDone] = useState(0);
  useEffect(() => {
    if (!isAnimated || done >= length) return;
    const timer = setTimeout(() => setDone(done + 1), done === 0 ? WAIT_MS : STEP_MS);
    return () => clearTimeout(timer);
  }, [isAnimated, done, length]);
  return isAnimated ? done : length;
}
