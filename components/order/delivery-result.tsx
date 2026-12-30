/** Step 3 of recording a delivery: it is saved, and this is what really happened to each invoice. */
import { BeforeAfter } from "@/components/before-after";
import { Button, ButtonLink } from "@/components/button";
import { count } from "@/lib/client/format";
import { focusOnMount } from "@/lib/client/focus";
import type { DeliveryPreview, DeliveryResult } from "@/lib/views";

interface DeliveryResultStepProps {
  result: DeliveryResult;
  preview: DeliveryPreview;
  /** The invoice the visitor came from, if any. */
  invoiceId: string | null;
  /** Null when everything ordered has arrived. */
  onAnother: (() => void) | null;
}

export function DeliveryResultStep({ result, preview, invoiceId, onAnother }: DeliveryResultStepProps) {
  // The outcome now comes from the saved order, not from the preview.
  const rows = preview.invoices.map((row) => {
    const now = result.order.invoices.find((invoice) => invoice.id === row.runId);
    return now?.outcome ? { ...row, after: now.outcome, sentence: now.sentence } : row;
  });
  const approved = rows.filter((row) => row.after === "approved");
  const others = rows.filter((row) => row.after !== "approved");
  const next = rows.find((row) => row.runId === invoiceId) ?? others[0];

  return (
    <div>
      <h2 ref={focusOnMount} tabIndex={-1} className="text-lg font-medium outline-none">
        {result.grn} is recorded.{rows.length > 0 && ` ${count(approved.length, "invoice")} approved for payment${others.length > 0 ? `, ${others.length} still ${others.length === 1 ? "needs" : "need"} a person` : ""}.`}
      </h2>
      <p className="mt-1 mb-4 text-sm text-ink-soft">The invoices were checked again on their saved reading, so this used no AI.</p>
      {rows.length > 0 && <BeforeAfter rows={rows} />}
      <div className="mt-5 flex flex-wrap gap-3">
        {next
          ? <ButtonLink tone="main" href={`/runs/${next.runId}`}>{next.after === "approved" ? `Back to ${next.invoiceNumber ?? "the invoice"}` : `See what ${next.invoiceNumber ?? "the invoice"} still needs`}</ButtonLink>
          : <ButtonLink tone="main" href="/">Check another invoice</ButtonLink>}
        {onAnother && <Button onClick={onAnother}>Record another delivery</Button>}
      </div>
    </div>
  );
}
