/** One purchase order. Everything on it is fetched by the browser. */
import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/notice";
import { OrderScreen } from "@/components/order/order-screen";

export async function generateMetadata({ params }: { params: Promise<{ po: string }> }): Promise<Metadata> {
  return { title: decodeURIComponent((await params).po) };
}

export default async function OrderPage({ params }: { params: Promise<{ po: string }> }) {
  const poNumber = decodeURIComponent((await params).po);
  return (
    <div className="pt-6 sm:pt-8">
      <Suspense fallback={<Loading what="the order" />}>
        <OrderScreen key={poNumber} poNumber={poNumber} />
      </Suspense>
    </div>
  );
}
