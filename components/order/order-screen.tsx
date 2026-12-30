"use client";
/** Loads one purchase order, or first starts the example whose invoices belong to it. */
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { useOrder } from "@/lib/client/use-order";
import { LiveReadings } from "./live-readings";
import { OrderLoading } from "./order-loading";
import { OrderPage } from "./order-page";

export function OrderScreen({ poNumber }: { poNumber: string }) {
  // Kept as they were when the page opened, because the address changes once the example has started.
  const params = useSearchParams();
  const [exampleKey] = useState(params.get("example"));
  const [invoiceId] = useState(params.get("invoice"));
  const { order, setOrder, started, isWorking, startProblem, startExample, problem, reload } = useOrder(poNumber, exampleKey);

  if (problem?.notFound) {
    return (
      <Card>
        <h1 className="sr-only">Order not found</h1>
        <EmptyState icon="package" title={`There is no order ${poNumber}`} action={<ButtonLink href="/orders">See all orders</ButtonLink>}>Check the number, or choose the order from the list.</EmptyState>
      </Card>
    );
  }
  if (problem && !order) return <Card><h1 className="sr-only">{poNumber}</h1><ErrorState message={problem.message} onRetry={reload} /></Card>;
  if (!order && !isWorking && !startProblem) return <OrderLoading poNumber={poNumber} />;

  return (
    <>
      {startProblem && (
        <Banner kind="problem" title="The example couldn't be started" className="mb-4" end={exampleKey && <Button size="small" icon="refresh" onClick={() => startExample(exampleKey)}>Try again</Button>}>{startProblem}</Banner>
      )}
      {problem && order && <Banner kind="problem" className="mb-4" end={<Button size="small" icon="refresh" onClick={reload}>Try again</Button>}>{problem.message} What you see may be out of date.</Banner>}
      {order ? (
        <OrderPage order={order} cameFrom={invoiceId} started={started} isWorking={isWorking} onChange={setOrder} onReload={reload} onStartExample={startExample} />
      ) : isWorking && (
        <>
          <PageHeader title={poNumber} back={{ href: "/orders", label: "Back to all orders" }}>Starting the example.</PageHeader>
          <LiveReadings order={null} started={started} />
        </>
      )}
    </>
  );
}
