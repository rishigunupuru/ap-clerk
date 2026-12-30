/** The four numbers at the top. Each one adds up to rows in the list below. */
import { KeyFigures } from "@/components/ui/key-figures";
import { Skeleton } from "@/components/ui/skeleton";
import { count } from "@/lib/client/format";
import { formatRupees } from "@/lib/money";
import type { DashboardView } from "@/lib/views";

export function Figures({ view }: { view: DashboardView | null }) {
  if (!view) {
    const labels = ["Needs a person", "Amount held", "Approved without help", "Duplicates stopped"];
    return <KeyFigures figures={labels.map((label) => ({ label, value: null, note: <Skeleton className="w-28" /> }))} />;
  }
  const { needsPerson, held, approvedWithoutHelp, duplicates } = view;
  return (
    <KeyFigures figures={[
      { label: "Needs a person", value: needsPerson.count, note: needsPerson.people.map((one) => `${one.person.name} ${one.count}`).join(", ") || "Nothing is waiting" },
      { label: "Amount held", value: formatRupees(held.amount), note: held.count > 0 ? `${count(held.count, "invoice")} on hold` : "Nothing is on hold" },
      { label: "Approved without help", value: approvedWithoutHelp.count, unit: `of ${approvedWithoutHelp.of}`, note: approvedWithoutHelp.count > 0 ? `${formatRupees(approvedWithoutHelp.amount)} approved for payment` : "None so far" },
      { label: "Duplicates stopped", value: duplicates.count, note: duplicates.count > 0 ? `${formatRupees(duplicates.amount)} billed a second time` : "None so far" },
    ]} />
  );
}
