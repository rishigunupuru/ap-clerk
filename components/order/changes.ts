/** What a delivery does to each invoice, as rows for the "before and now" table. */
import { asHeadline } from "@/components/question/words";
import type { BarPart } from "@/components/ui/bar-row";
import { STATUS } from "@/components/ui/status-pill";
import { count } from "@/lib/client/format";
import { formatRupees } from "@/lib/money";
import type { Outcome, Paise } from "@/lib/types";
import type { DeliveryPreview, OrderView } from "@/lib/views";
import { amountOf, byNumber, quantityOf, sum, type OrderInvoice } from "./words";

export interface Change {
  runId: string;
  invoiceNumber: string;
  /** Null for an invoice on another order that changed because of this delivery. */
  quantity: number | null;
  total: Paise | null;
  before: Outcome;
  after: Outcome;
  why: string;
}

type Checked = DeliveryPreview["invoices"][number];

/** What saving would do. Every outcome comes from the server's preview. */
export function previewedChanges(order: OrderView, invoices: Checked[]): Change[] {
  return byNumber(invoices).map((row) => {
    const now = order.invoices.find(({ id }) => id === row.runId);
    // The list has a shorter wording for the same sentence.
    const why = now?.sentence === row.sentence ? now.short : row.sentence;
    return changeOf(order, row, now, row.after, row.after === "approved" ? null : why);
  });
}

/** What saving did, and where each invoice stands now. Someone may have answered a question since. */
export function savedChanges(order: OrderView, invoices: Checked[]): Change[] {
  return byNumber(invoices).map((row) => {
    const now = order.invoices.find(({ id }) => id === row.runId);
    return changeOf(order, row, now, now?.outcome ?? row.after, row.after === "approved" ? null : now?.short ?? row.sentence);
  });
}

/** `why` is null when the delivery alone was enough. Then the quantity is the reason. */
function changeOf(order: OrderView, row: Checked, now: OrderInvoice | undefined, after: Outcome, why: string | null): Change {
  const quantity = now ? quantityOf(now) : null;
  return {
    runId: row.runId, invoiceNumber: row.invoiceNumber ?? "No number", quantity, total: row.total, before: row.before, after,
    why: why ? asHeadline(why) : (quantity ? `${amountOf(quantity, order.lines)} received` : "Everything matches"),
  };
}

const ORDER: Outcome[] = ["approved", "needs_review", "held", "blocked", "rejected"];

/** The parts of one bar: the amount per outcome. */
export function partsOf(changes: Change[], when: "before" | "after"): BarPart[] {
  return ORDER.flatMap((outcome) => {
    const group = changes.filter((change) => change[when] === outcome);
    if (group.length === 0) return [];
    const value = sum(group.map(({ total }) => total ?? 0));
    const text = group.length > 1 ? `${formatRupees(value)}, ${count(group.length, "invoice")}` : formatRupees(value);
    return [{ key: outcome, label: outcomeWord(outcome), text, value, tone: STATUS[outcome].tone }];
  });
}

/** "₹7,56,000 approved for payment, ₹2,52,000 held" */
export function totalsInWords(changes: Change[]): string {
  return partsOf(changes, "after").map(({ label, value }) => `${formatRupees(value)} ${label.toLowerCase()}`).join(", ");
}

export function outcomeWord(outcome: Outcome): string {
  return outcome === "approved" ? "Approved for payment" : STATUS[outcome].word;
}
