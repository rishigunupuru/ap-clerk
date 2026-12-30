/** The draft journal entry for the month-end close. */
import type { Metadata } from "next";
import { MonthEndScreen } from "@/components/month-end/month-end-screen";

export const metadata: Metadata = { title: "Month-end" };

export default function MonthEndPage() {
  return <MonthEndScreen />;
}
