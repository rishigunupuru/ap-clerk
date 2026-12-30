"use client";
/** One purchase order. On the left what is known about it, on the right the one thing a person has to do next. */
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/shell/page-header";
import { useShell } from "@/components/shell/shell-state";
import { Button } from "@/components/ui/button";
import { NextExample } from "@/components/run/next-steps";
import { formatDate, midSentence, shortName } from "@/lib/client/format";
import type { StartedRun } from "@/lib/client/use-order";
import { formatRupees } from "@/lib/money";
import { number } from "@/lib/rules/words";
import type { OrderView } from "@/lib/views";
import { ChangeCard } from "./change-card";
import { previewedChanges, savedChanges, type Change } from "./changes";
import { DeliveriesCard } from "./deliveries-card";
import { DeliveryConfirm, totalsOf } from "./delivery-confirm";
import { InvoicesCard } from "./invoices-card";
import type { SavedDelivery } from "./last-delivery";
import { LinesCard } from "./lines-card";
import { LiveReadings } from "./live-readings";
import { NextTask } from "./next-task";
import { OrderBanner } from "./order-banner";
import { ServiceCard } from "./service-card";
import { UsageCard } from "./usage-card";
import { useAnswers } from "./use-answers";
import { useDelivery, type CheckedDelivery } from "./use-delivery";
import { amountOf, exampleOf, isWaiting, sum } from "./words";

interface OrderPageProps {
  order: OrderView;
  /** The invoice whose "Record a delivery" button led here, if any. */
  cameFrom: string | null;
  /** Invoices of an example that this page has just started. */
  started: StartedRun[];
  isWorking: boolean;
  onChange: (order: OrderView) => void;
  onReload: () => void;
  onStartExample: (key: string) => void;
}

export function OrderPage({ order, cameFrom, started, isWorking, onChange, onReload, onStartExample }: OrderPageProps) {
  const { refreshWaiting } = useShell();
  const delivery = useDelivery(order, { onSaved: (next) => { onChange(next); refreshWaiting(); }, onStale: onReload });
  const answers = useAnswers(order, () => { onReload(); refreshWaiting(); });
  /** How often "Show the change again" was pressed. A new number starts the card from the beginning. */
  const [replays, setReplays] = useState(0);

  // An example that has just been read changes how many invoices wait for a person.
  useEffect(() => { if (!isWorking) refreshWaiting(); }, [isWorking, refreshWaiting]);

  const { checked, saved, savedNow } = delivery;
  const canRunLive = exampleOf(order) === "delivery" && !isWorking && !checked;
  const hasRunLive = started.length > 0;
  // While a question is open, the next example is up here. After that it ends the result.
  const exampleKey = order.invoices.some(isWaiting) ? exampleOf(order) : null;
  // Right after a delivery, an open question or its result comes first. The page source has the order that phones show, and so does the Tab key.
  const hasNews = saved !== null && !checked && (answers.closed !== null || order.invoices.some(isWaiting));

  const task = (
    <div key="task" className="grid min-w-0 gap-4 xl:col-start-2 xl:row-span-2 xl:row-start-1">
      {checked
        ? <DeliveryConfirm checked={checked} receiver={order.receiver} isSaving={delivery.isBusy} problem={delivery.problem} onSave={() => delivery.save(checked)} onBack={delivery.backToForm} />
        : <NextTask order={order} delivery={delivery} answers={answers} />}
    </div>
  );
  const invoices = (
    <div key="invoices" className="min-w-0 xl:col-start-1">
      {checked ? (
        <Preview order={order} checked={checked} />
      ) : saved ? (
        <ChangeCard key={replays} title={isUntouched(order, saved) ? "What the delivery changed" : "Before the delivery and now"} order={order}
          changes={savedChanges(order, saved.invoices)} notes={notesFor(order, order.receipts.at(-1)!)} isPreview={false} plays={savedNow || replays > 0} />
      ) : (
        <InvoicesCard order={order} />
      )}
    </div>
  );
  const goods = (
    <div key="goods" className="grid min-w-0 gap-4 xl:col-start-1">
      {order.kind === "service" ? <ServiceCard order={order} waiting={answers.waiting} /> : order.lines.length > 1 ? <LinesCard order={order} /> : <UsageCard order={order} />}
      {(!saved || order.receipts.length > 1) && <DeliveriesCard order={order} />}
    </div>
  );

  return (
    <>
      <PageHeader title={`${order.number}, ${midSentence(order.title)}`} back={cameFrom ? { href: `/runs/${cameFrom}`, label: "Back to the invoice", always: true } : { href: "/orders", label: "Back to all orders" }} facts={factsAbout(order)}
        actions={saved && !checked && !isWorking ? <><Button icon="refresh" onClick={() => setReplays(replays + 1)}>Show the change again</Button>{exampleKey && <NextExample exampleKey={exampleKey} />}</>
          : canRunLive && <Button icon={hasRunLive ? "refresh" : "play"} onClick={() => onStartExample("delivery")}>{hasRunLive ? "Run again" : "Run this example live"}</Button>} />

      {isWorking ? <LiveReadings order={order} started={started} /> : (
        <>
          <OrderBanner order={order} delivery={delivery} started={started} />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_22rem] xl:grid-rows-[auto_1fr] xl:items-start">
            {hasNews ? [task, invoices, goods] : [invoices, task, goods]}
          </div>
        </>
      )}
    </>
  );
}

function factsAbout(order: OrderView) {
  const [line] = order.lines;
  const ordered = order.lines.length === 1 ? `${number(line.qty)} at ${formatRupees(line.unitPrice)}` : amountOf(sum(order.lines.map(({ qty }) => qty)), order.lines);
  return [
    { label: "Supplier", value: shortName(order.vendorName) },
    ...(order.kind === "goods" ? [{ label: "Ordered", value: ordered }] : []),
    { label: "Before tax", value: formatRupees(order.value) },
    { label: "Raised", value: formatDate(order.createdOn) },
    ...(order.status === "closed" ? [{ label: "Status", value: "Closed" }] : []),
  ];
}

function Preview({ order, checked: { delivery, preview } }: { order: OrderView; checked: CheckedDelivery }) {
  const changes: Change[] = previewedChanges(order, preview.invoices);
  if (changes.length === 0) return <InvoicesCard order={order} />;
  const { accepted } = totalsOf(delivery);
  const before = sum(order.lines.map((line) => line.accepted));
  return <ChangeCard title="What this delivery would change" order={order} changes={changes} notes={{ before: receivedWords(order, before), after: receivedWords(order, before + accepted) }} isPreview plays={false} />;
}

function notesFor(order: OrderView, receipt: OrderView["receipts"][number]) {
  const now = sum(order.lines.map((line) => line.accepted));
  return { before: receivedWords(order, now - sum(receipt.lines.map(({ acceptedQty }) => acceptedQty))), after: receivedWords(order, now) };
}

function receivedWords(order: OrderView, qty: number): string {
  if (qty === 0) return "Nothing received";
  return qty >= sum(order.lines.map((line) => line.qty)) ? "All received" : `${number(qty)} received`;
}

/** False once a person has answered a question after the delivery. */
function isUntouched(order: OrderView, saved: SavedDelivery): boolean {
  return saved.invoices.every((row) => order.invoices.find(({ id }) => id === row.runId)?.outcome === row.after);
}
