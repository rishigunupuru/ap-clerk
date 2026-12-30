/** Every invoice: what needs a person now, a few figures, and the past runs. */
import type { Metadata } from "next";
import { DashboardScreen } from "@/components/dashboard/dashboard-screen";

export const metadata: Metadata = { title: "Invoices" };

export default function InvoicesPage() {
  return <DashboardScreen />;
}
