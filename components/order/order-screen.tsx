"use client";
/** One purchase order: what arrived, which invoices are waiting for it, and the form that records a delivery. */
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ButtonLink } from "@/components/button";
import { Empty, Loading, Problem } from "@/components/notice";
import { useOrder } from "@/lib/client/use-order";
import { DeliveryCard } from "./delivery-card";
import { InvoiceList } from "./invoice-list";
import { OrderSummary } from "./order-summary";
import { PastDeliveries } from "./past-deliveries";

export function OrderScreen({ poNumber }: { poNumber: string }) {
  const params = useSearchParams();
  // Kept as they were when the page opened, because the address changes once the example has started.
  const [exampleKey] = useState(params.get("example"));
  const [invoiceId] = useState(params.get("invoice"));
  const { order, setOrder, started, isWorking, startProblem, startExample, problem, reload } = useOrder(poNumber, exampleKey);

  if (problem?.notFound) {
    return (
      <Empty title={`There is no order ${poNumber}`}>
        <p className="mb-4">Check the number, or open an order from one of its invoices.</p>
        <ButtonLink href="/invoices" tone="main">See all invoices</ButtonLink>
      </Empty>
    );
  }

  return (
    <div className="space-y-8">
      {startProblem && <Problem message={startProblem} onRetry={exampleKey ? () => startExample(exampleKey) : undefined} />}
      {problem && <Problem message={problem.message} onRetry={reload} />}
      {!order && !problem && <Loading what={exampleKey ? "the example" : "the order"} />}
      {order && (
        <>
          <OrderSummary order={order} />
          <div className="grid gap-8 lg:grid-cols-[5fr_7fr] lg:gap-x-10 xl:gap-x-14">
            <InvoiceList invoices={order.invoices} started={started} />
            <div className="min-w-0 space-y-10">
              {isWorking && (
                <p className="border-t border-ink pt-3 text-ink-soft">
                  {started.length > 1 ? `${started.length} invoices are being read at the same time.` : "An invoice is being read."} When that is done, you can record a delivery as {order.receiver.name}.
                </p>
              )}
              {!isWorking && order.kind === "goods" && order.status === "open" && <DeliveryCard order={order} invoiceId={invoiceId} onSaved={setOrder} onStale={reload} />}
              {order.kind === "goods" && <PastDeliveries order={order} />}
            </div>
          </div>
          <p role="status" className="sr-only">{isWorking ? "Reading the invoices." : `${order.invoices.length} invoices on this order are up to date.`}</p>
        </>
      )}
    </div>
  );
}
