/** Shown beside an order that waits for nobody, so the page says so instead of leaving a gap. */
import Link from "next/link";
import { Icon } from "@/components/icons";
import { NextSteps } from "@/components/run/next-steps";
import { Card } from "@/components/ui/card";
import type { OrderView } from "@/lib/views";

export function NothingToDo({ order, exampleKey }: { order: OrderView; exampleKey: string | null }) {
  const { title, text, link } = wordsFor(order);
  return (
    <Card className="p-4">
      <div className="flex gap-3">
        <Icon name="check-circle" size={18} className="mt-px text-approved-dot" />
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          <p className="mt-1 text-ink-soft">{text}</p>
          {link && <Link href="/month-end" className="mt-2 inline-block font-medium text-accent underline-offset-3 hover:underline">See the month-end draft</Link>}
        </div>
      </div>
      {exampleKey && <NextSteps exampleKey={exampleKey} isApproved={false} />}
    </Card>
  );
}

function wordsFor({ kind, status, lines, invoices }: OrderView): { title: string; text: string; link?: boolean } {
  const title = "Nobody has to do anything";
  if (status === "closed") return { title: "This order is closed", text: "Nothing more can be received or billed on it." };
  if (kind === "service") return { title, text: "No invoice is waiting. The buyer confirms each month's work, and an invoice is checked against that." };
  if (lines.every((line) => line.billedApproved >= line.qty)) return { title, text: "Everything has arrived and is approved for payment." };
  if (invoices.length === 0) return { title, text: "Everything has arrived, but no invoice has come in. The cost is already in the draft for finance.", link: true };
  return { title, text: "Everything has arrived, and no invoice on this order is waiting.", link: true };
}
