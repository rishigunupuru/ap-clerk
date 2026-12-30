/** How much staff time AP Clerk can save, with every assumption on show. */
import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { TimeSavedScreen } from "@/components/time-saved/time-saved-screen";

export const metadata: Metadata = { title: "Time saved" };

export default function TimeSavedPage() {
  return (
    <>
      <PageHeader title="Time saved">
        How much staff time AP Clerk could save. This is an estimate, so change the numbers to match your team.
      </PageHeader>
      <TimeSavedScreen />
    </>
  );
}
