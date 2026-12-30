/** How much staff time AP Clerk can save, with every assumption on show. */
import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { TimeSavedScreen } from "@/components/time-saved/time-saved-screen";

export const metadata: Metadata = { title: "Time saved" };

export default function TimeSavedPage() {
  return (
    <>
      <PageHeader title="Time saved">
        A person spends about 10 minutes on an invoice. With AP Clerk they release the payment and answer the questions it can&apos;t settle itself. Change the numbers to match your team.
      </PageHeader>
      <TimeSavedScreen />
    </>
  );
}
