/** The most important thing that just happened on the order page, across its whole width. */
import { Banner } from "@/components/ui/banner";
import { focusOnMount } from "@/lib/client/focus";
import { formatSeconds, formatTime } from "@/lib/client/format";
import type { StartedRun } from "@/lib/client/use-order";
import { list, number } from "@/lib/rules/words";
import type { OrderView } from "@/lib/views";
import type { SavedDelivery } from "./last-delivery";
import { DELIVERY_ID, QUESTIONS_ID } from "./next-task";
import type { CheckedDelivery, useDelivery } from "./use-delivery";
import { amountOf, byNumber, capitalised, inWords, invoicesInWords, isWaiting, sum } from "./words";

interface OrderBannerProps {
  order: OrderView;
  delivery: ReturnType<typeof useDelivery>;
  /** Invoices of an example that this page has just started. */
  started: StartedRun[];
}

export function OrderBanner({ order, delivery, started }: OrderBannerProps) {
  const { checked, saved, savedNow } = delivery;
  // The step before has just disappeared, so the page scrolls to the news and screen readers follow.
  if (checked) return <div key={checked.preview.token} ref={focusOnMount} tabIndex={-1} className="outline-none"><PreviewBanner checked={checked} /></div>;
  if (saved) return <div key={saved.grn} ref={savedNow ? focusOnMount : null} tabIndex={-1} className="outline-none"><SavedBanner order={order} saved={saved} /></div>;
  if (started.length > 0) {
    const slowest = Math.max(...order.invoices.map(({ finishedInMs }) => finishedInMs ?? 0));
    return <Banner className="mb-4" title={`${invoicesInWords(started.length)} read and checked at the same time, in ${formatSeconds(slowest)}`}>
      Nothing has arrived for this order yet, so none of them can be approved.
      {/* On wide screens the form is right beside this. */}
      <a href={`#${DELIVERY_ID}`} className="block font-medium text-accent underline underline-offset-3 xl:hidden">Record the delivery</a>
    </Banner>;
  }
  return null;
}

function PreviewBanner({ checked: { preview, isRefreshed } }: { checked: CheckedDelivery }) {
  if (isRefreshed) {
    return <Banner kind="attention" className="mb-4" title="This order changed while you were looking at it">Nothing was saved. The result below is new, so check it again before you record the delivery.</Banner>;
  }
  const all = preview.invoices.length;
  const approved = preview.invoices.filter(({ before, after }) => before !== "approved" && after === "approved").length;
  const result = all === 0 ? "No invoice is waiting for this delivery."
    : approved === 0 ? "If you record it, no invoice can be approved yet. The table says why."
    : all === 1 ? "If you record it, the invoice moves to approved for payment."
    : `If you record it, ${inWords(approved)} of ${inWords(all)} invoices ${approved === 1 ? "moves" : "move"} to approved for payment.`;
  return <Banner className="mb-4" title="Nothing is saved yet">{result}</Banner>;
}

function SavedBanner({ order, saved }: { order: OrderView; saved: SavedDelivery }) {
  const receipt = order.receipts.at(-1)!;
  const accepted = sum(receipt.lines.map(({ acceptedQty }) => acceptedQty));
  const rejected = sum(receipt.lines.map(({ rejectedQty }) => rejectedQty));
  const all = saved.invoices.length;
  const approved = saved.invoices.filter(({ before, after }) => before !== "approved" && after === "approved").length;
  const who = all === 1 ? "The invoice was" : `All ${inWords(all)} invoices were`;
  const result = approved === 0 ? "None can be approved yet." : `${all === 1 ? "It" : capitalised(inWords(approved))} ${approved === 1 ? "was" : "were"} approved for payment.`;
  const checkedAgain = all === 0 ? "No invoice was waiting for it." : `${who} checked again in ${formatSeconds(saved.ms).replace(" s", "\u00a0s")}. ${result}`;
  return (
    <Banner kind="success" icon="package-check" className="mb-4" end={formatTime(saved.savedAt)}
      title={`${receipt.recordedBy} recorded ${amountOf(accepted, order.lines)} received${rejected > 0 ? ` and ${number(rejected)} rejected` : ""}`}>
      {receipt.challanNo ? `Challan ${receipt.challanNo}` : "No challan"}, receipt {receipt.grn}. {checkedAgain}
      <StillOpen order={order} />
    </Banner>
  );
}

/** "SBP-803 is still held. Answer the question" */
function StillOpen({ order }: { order: OrderView }) {
  const open = byNumber(order.invoices).filter(isWaiting);
  if (open.length === 0) return null;
  const names = list(open.map(({ invoiceNumber }) => invoiceNumber ?? "An invoice"));
  const isOne = open.length === 1;
  const isHeld = open.every(({ outcome }) => outcome === "held");
  // Goods that haven't arrived yet are nothing a person can answer.
  const hasQuestion = open.some(({ headline }) => headline !== "R9");
  return (
    <p className="font-medium text-ink">
      {names} {isHeld ? `${isOne ? "is" : "are"} still held.` : `still ${isOne ? "needs" : "need"} an answer.`}
      {hasQuestion && <> <a href={`#${QUESTIONS_ID}`} className="text-accent underline underline-offset-3">Answer the question</a></>}
    </p>
  );
}
