/** Every purchase order. */
import type { Metadata } from "next";
import { OrdersScreen } from "@/components/order/orders-screen";

export const metadata: Metadata = { title: "Orders and deliveries" };

export default function OrdersPage() {
  return <OrdersScreen />;
}
