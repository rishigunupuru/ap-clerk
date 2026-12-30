"use client";
/** The same sum for the invoices in this demo. The counts and seconds are measured. The minutes are the ones typed above. */
import { Card, CardHeader } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/empty-state";
import { KeyValues } from "@/components/ui/key-values";
import { Skeleton } from "@/components/ui/skeleton";
import { useLoad } from "@/lib/client/use-load";
import { inHours, timeSaved } from "@/lib/time-saved";
import type { DashboardView } from "@/lib/views";

/** Null while a number above isn't filled in. */
interface ThisDemoProps {
  byHand: number | null;
  always: number | null;
  perQuestion: number | null;
}

export function ThisDemo({ byHand, always, perQuestion }: ThisDemoProps) {
  const { data: view, problem, reload } = useLoad<DashboardView>("/api/dashboard");
  if (problem && !view) return <Card><ErrorState title="The invoices couldn't be loaded" message={problem.message} onRetry={reload} /></Card>;

  const checked = view?.approvedWithoutHelp.of ?? 0;
  const { invoices: asked, answers } = view?.neededPerson ?? { invoices: 0, answers: 0 };
  const seconds = view?.timeToDecision.typicalSeconds;
  const ready = byHand !== null && always !== null && perQuestion !== null;
  const result = ready ? timeSaved(checked, answers, byHand, perQuestion, always) : null;
  return (
    <Card>
      <CardHeader title="The invoices in this demo" end="Mostly problem cases, on purpose" />
      <div className="px-4 pb-4">
        {view ? (
          <KeyValues items={[
            { label: "Invoices checked", value: checked },
            { label: "Needed a person", value: asked },
            { label: "Answers needed", value: answers },
            { label: "Time to check one, typically", value: seconds ? `${seconds.toFixed(1)} seconds` : "None yet" },
            { label: "Staff time saved", value: result ? <>Up to <span className="whitespace-nowrap">{inHours(result.saved)}</span> of <span className="whitespace-nowrap">{inHours(result.byHand)}</span></> : "Fill in the minutes above" },
          ]} />
        ) : <Skeleton className="h-28 w-full" />}
      </div>
    </Card>
  );
}
