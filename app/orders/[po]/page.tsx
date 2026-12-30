/** One purchase order. Everything on it is fetched by the browser. */
import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderLoading } from "@/components/order/order-loading";
import { OrderScreen } from "@/components/order/order-screen";

type Props = { params: Promise<{ po: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: decodeURIComponent((await params).po) };
}

export default async function OrderPage({ params }: Props) {
  const poNumber = decodeURIComponent((await params).po);
  return (
    <Suspense fallback={<OrderLoading poNumber={poNumber} />}>
      <OrderScreen key={poNumber} poNumber={poNumber} />
    </Suspense>
  );
}
