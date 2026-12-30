/** Step 2 of recording a delivery: what it would change, before anything is saved. */
import { BeforeAfter } from "@/components/before-after";
import { Button } from "@/components/button";
import { Caution, Notice } from "@/components/notice";
import { count, formatDate } from "@/lib/client/format";
import { focusOnMount } from "@/lib/client/focus";
import { countOf, number } from "@/lib/rules/words";
import type { DeliveryInput, DeliveryPreview, OrderView } from "@/lib/views";

interface DeliveryPreviewStepProps {
  delivery: DeliveryInput;
  preview: DeliveryPreview;
  refused: string | null;
  order: OrderView;
  isSaving: boolean;
  onSave: () => void;
  onBack: () => void;
}

export function DeliveryPreviewStep({ delivery, preview, refused, order, isSaving, onSave, onBack }: DeliveryPreviewStepProps) {
  const accepted = delivery.lines.reduce((sum, line) => sum + line.acceptedQty, 0);
  const rejected = delivery.lines.reduce((sum, line) => sum + line.rejectedQty, 0);
  const approved = preview.invoices.filter((invoice) => invoice.before !== "approved" && invoice.after === "approved").length;

  return (
    <div>
      {refused && <div className="mb-4"><Notice>{refused} Nothing was saved. Below is the new result, so look again before you record it.</Notice></div>}
      <div className="rounded border border-dashed border-rule-strong p-4">
        <h2 ref={focusOnMount} tabIndex={-1} className="text-lg font-medium outline-none">Nothing is saved yet</h2>
        <p className="mt-1 text-sm text-ink-soft">
          {delivery.lines.map((line) => countOf(line.acceptedQty, order.lines.find((one) => one.lineNo === line.lineNo)!)).join(", ")} accepted
          {rejected > 0 && `, ${number(rejected)} rejected`}, {formatDate(delivery.receivedOn)}, {delivery.challanNo ? `challan ${delivery.challanNo}` : "no challan number"}.
        </p>
        {preview.warnings.map((warning) => <div key={warning} className="mt-3"><Caution>{warning}</Caution></div>)}
        <p className="mt-4 mb-2 text-sm font-medium">
          {preview.invoices.length === 0 ? "No invoice is waiting for this delivery." : `If you record this, ${number(approved)} of ${count(preview.invoices.length, "invoice")} ${approved === 1 ? "moves" : "move"} to approved for payment:`}
        </p>
        {preview.invoices.length > 0 && <BeforeAfter rows={preview.invoices} />}
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button tone="main" busy={isSaving} onClick={onSave}>Record {number(accepted)} received{rejected > 0 && ` and ${number(rejected)} rejected`}</Button>
        <Button disabled={isSaving} onClick={onBack}>Change the numbers</Button>
      </div>
    </div>
  );
}
