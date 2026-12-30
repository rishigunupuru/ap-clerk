/** Four figures, each with a plain definition so nobody has to guess what is counted. */
import { formatCost, formatSeconds } from "@/lib/client/format";
import { formatRupees } from "@/lib/money";
import type { DashboardView } from "@/lib/views";

export function KeyFigures({ figures }: { figures: DashboardView["figures"] }) {
  const { processed, approvedAlone, heldForChecking, duplicatesStopped, medianSeconds, aiCostMicroUsd } = figures;
  const rows = [
    { label: "Processed", value: String(processed), meaning: "Invoices checked in this demo. Sample history is not counted." },
    { label: "Approved without help", value: String(approvedAlone), meaning: "Approved for payment with no person stepping in." },
    { label: "Held for checking", value: formatRupees(heldForChecking), meaning: "Total of the invoices that wait for a person now." },
    { label: "Duplicates stopped", value: formatRupees(duplicatesStopped), meaning: "Total of the invoices stopped because we had them already." },
  ];
  return (
    <section aria-label="Figures">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-6 border-t border-ink pt-4 lg:grid-cols-4 lg:gap-x-8">
        {rows.map(({ label, value, meaning }) => (
          <div key={label}>
            <dt className="text-sm font-medium">{label}</dt>
            <dd>
              <span className="block text-xl font-semibold tracking-tight">{value}</span>
              <span className="block max-w-[34ch] text-xs text-ink-soft">{meaning}</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 text-sm text-ink-soft">
        {medianSeconds !== null && `A typical invoice took ${formatSeconds(medianSeconds * 1000)}. Half were faster. `}
        Claude&apos;s reading has cost {formatCost(aiCostMicroUsd)} so far.
      </p>
    </section>
  );
}
