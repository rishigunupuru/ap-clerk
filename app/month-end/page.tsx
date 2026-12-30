/** A draft list for the month-end close. */
import type { Metadata } from "next";
import { MonthEndScreen } from "@/components/month-end/month-end-screen";

export const metadata: Metadata = { title: "Month-end" };

export default function MonthEndPage() {
  return (
    <div className="pt-6 sm:pt-8">
      <h1 className="text-xl font-semibold tracking-tight">Month-end</h1>
      <p className="mt-1 mb-8 max-w-[72ch] text-ink-soft">
        Goods and work we have accepted, but whose invoices are not approved for payment yet. Finance needs this at month-end, because the cost belongs to this month even if the invoice is late or stuck.
      </p>
      <MonthEndScreen />
    </div>
  );
}
