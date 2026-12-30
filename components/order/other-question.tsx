/** An invoice that waits for something this page can't settle, such as a higher order value. It is answered on the invoice's own page. */
import { ButtonLink } from "@/components/ui/button";
import { DecisionCard } from "@/components/ui/card";
import { STATUS } from "@/components/ui/status-pill";
import { formatRupees } from "@/lib/money";
import { personInWords, type OrderInvoice } from "./words";

export function OtherQuestion({ invoice }: { invoice: Pick<OrderInvoice, "id" | "invoiceNumber" | "outcome" | "total" | "short" | "waitingFor"> }) {
  const { id, invoiceNumber, outcome, total, short, waitingFor } = invoice;
  const { word, tone } = STATUS[outcome ?? "running"];
  const name = invoiceNumber ?? "The invoice";
  return (
    <DecisionCard tone={tone} icon={outcome === "needs_review" ? "question" : "alert"} strip={outcome === "held" ? `${name} is held` : `${name}: ${word.toLowerCase()}`} stripEnd={formatRupees(total ?? 0)} title={short.replace(/\.$/, "")}>
      {waitingFor && <p className="mt-1 text-ink-soft">{personInWords(waitingFor)}, answers this on the invoice.</p>}
      <ButtonLink href={`/runs/${id}`} size="large" className="mt-4 w-full">Open {name}</ButtonLink>
    </DecisionCard>
  );
}
