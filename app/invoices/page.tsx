/** Every invoice, with tabs, search and sorting. */
import type { Metadata } from "next";
import { InvoicesScreen } from "@/components/invoices/invoices-screen";

export const metadata: Metadata = { title: "Invoices" };

export default function InvoicesPage() {
  return <InvoicesScreen />;
}
