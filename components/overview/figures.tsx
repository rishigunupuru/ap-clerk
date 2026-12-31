/** The numbers at the top. All but the time saved, which is an estimate, add up to rows in the list below. */
import Link from "next/link";
import { KeyFigures } from "@/components/ui/key-figures";
import { Skeleton } from "@/components/ui/skeleton";
import { count } from "@/lib/client/format";
import { formatRupees } from "@/lib/money";
import { inHours, timeSaved } from "@/lib/time-saved";
import type { DashboardView } from "@/lib/views";

export function Figures({ view }: { view: DashboardView | null }) {
  if (!view) {
    const labels = ["Time saved, up to", "Needs a person", "Amount held", "Approved without help", "Duplicates stopped"];
    return <KeyFigures figures={labels.map((label) => ({ label, value: null, note: <Skeleton className="w-28" /> }))} />;
  }
  const { needsPerson, neededPerson, held, approvedWithoutHelp, duplicates } = view;
  const checked = approvedWithoutHelp.of;
  const { saved, byHand } = timeSaved(checked, neededPerson.answers);
  return (
    <KeyFigures figures={[
      { label: "Time saved, up to", value: inHours(saved), note: <Link href="/time-saved" className="underline underline-offset-2 hover:text-ink">Of {inHours(byHand)} by hand, an estimate</Link> },
      { label: "Needs a person", value: needsPerson.count, note: needsPerson.people.map((one) => `${one.person.name} ${one.count}`).join(", ") || "Nothing is waiting" },
      { label: "Amount held", value: formatRupees(held.amount), note: held.count > 0 ? `${count(held.count, "invoice")} on hold, with tax` : "Nothing is on hold" },
      // Without this note, 1 of 9 looks like a weak result. The amount is in the chart "Invoices by outcome".
      { label: "Approved without help", value: approvedWithoutHelp.count, unit: `of ${approvedWithoutHelp.of}`, note: "Mostly problem cases, on purpose" },
      { label: "Duplicates stopped", value: duplicates.count, note: duplicates.count > 0 ? `${formatRupees(duplicates.amount)} billed a second time` : "None so far" },
    ]} />
  );
}
