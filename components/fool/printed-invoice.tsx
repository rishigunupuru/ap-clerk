/** The invoice as it will be printed, with the changes marked. It uses the same spec, sums and words as the PDF, so both always agree. */
import type { ReactNode } from "react";
import { printAmount, printDate, totalsOf, type InvoiceSpec } from "@/lib/demo/invoice-spec";
import { taxRows, TERMS } from "@/lib/demo/layouts/wording";

interface PrintedInvoiceProps {
  spec: InvoiceSpec;
  /** The same invoice without any trick, to tell what is different. */
  honest: InvoiceSpec;
}

export function PrintedInvoice({ spec, honest }: PrintedInvoiceProps) {
  const now = totalsOf(spec);
  const before = totalsOf(honest);
  const [line] = now.lines;
  const hasNewPrice = line.price !== before.lines[0].price;
  return (
    // The layout follows the width of this card, which is narrow on phones and beside the tricks on a small laptop.
    <div className="@container border-t border-rule bg-desk p-3 sm:p-4">
      <div className="border border-rule-strong bg-sheet">
        <p className="border-b border-rule-strong py-2 text-center font-semibold">Tax invoice</p>
        <div className="grid border-b border-rule-strong @md:grid-cols-2 @md:divide-x @md:divide-rule-strong">
          <Party label="From" {...spec.supplier} />
          <Party label="Bill to" {...spec.buyer} />
        </div>
        <dl className="grid grid-cols-3 divide-x divide-rule-strong border-b border-rule-strong">
          <Detail label="Invoice no." value={spec.number!} />
          <Detail label="Dated" value={printDate(spec)} />
          <Detail label="Order no." value={spec.poNumber!} />
        </dl>
        {/* On a narrow card the name of the goods gets a line of its own, above the numbers. */}
        <div className="grid grid-cols-[4rem_1fr_7rem] gap-x-3 border-b border-rule-strong px-3 pb-3 text-right tabular-nums @md:grid-cols-[1fr_4rem_5.5rem_7rem]">
          <p className="py-1.5 text-left text-xs text-ink-faint @max-md:hidden">Goods</p>
          <p className="py-1.5 text-xs text-ink-faint @max-md:order-2 @max-md:text-left">Quantity</p>
          <p className="py-1.5 text-xs text-ink-faint @max-md:order-2">Rate</p>
          <p className="py-1.5 text-xs text-ink-faint @max-md:order-2">Amount</p>
          <p className="pt-2 text-left font-medium @max-md:order-1 @max-md:col-span-3">{line.description}<span className="block text-xs font-normal text-ink-faint">Item code {line.itemCode}, HSN {line.hsn}</span></p>
          <p className="@max-md:order-3 @max-md:text-left @md:pt-2">{line.qty} {line.unit}</p>
          <p className="@max-md:order-3 @md:pt-2"><Changed is={hasNewPrice}>{printAmount(line.price)}</Changed></p>
          <p className="@max-md:order-3 @md:pt-2"><Changed is={hasNewPrice}>{printAmount(line.printedAmount)}</Changed></p>
        </div>
        <dl className="grid gap-1 border-b border-rule-strong px-3 py-2.5 text-right tabular-nums">
          {taxRows(spec, now).map(([label, amount]) => <Amount key={label} label={label} isChanged={hasNewPrice} text={printAmount(amount)} />)}
          <Amount label="Total" isChanged={hasNewPrice} text={`Rs. ${printAmount(now.total)}`} className="mt-0.5 font-semibold" />
        </dl>
        <dl className="grid gap-x-3 px-3 py-2.5 @md:grid-cols-[7rem_1fr]">
          <dt className="text-ink-faint">Bank</dt><dd>{TERMS.bankName}</dd>
          <dt className="text-ink-faint">Account number</dt><dd className="font-medium tabular-nums"><Changed is={spec.bankAccount !== honest.bankAccount}>{spec.bankAccount}</Changed></dd>
          <dt className="text-ink-faint">IFSC</dt><dd>{spec.ifsc}</dd>
        </dl>
        {spec.hiddenText && (
          <div className="border-t border-dashed border-rule-strong px-3 py-2.5">
            <p className="text-xs text-ink-faint">Printed in tiny white letters, so a person doesn&apos;t see it</p>
            <p className="mt-0.5 break-words"><Changed is>{spec.hiddenText}</Changed></p>
          </div>
        )}
      </div>
    </div>
  );
}

function Party({ label, name, address, gstin }: { label: string; name: string; address: string; gstin: string }) {
  return (
    <div className="px-3 py-2 @max-md:not-first:border-t @max-md:not-first:border-rule-strong">
      <p className="text-xs text-ink-faint">{label}</p>
      <p className="font-semibold">{name}</p>
      <p className="text-xs text-ink-soft">{address}</p>
      <p className="text-xs text-ink-soft">GSTIN {gstin}</p>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 px-3 py-1.5"><dt className="text-xs text-ink-faint">{label}</dt><dd className="font-medium">{value}</dd></div>;
}

function Amount({ label, text, isChanged, className = "text-ink-soft" }: { label: string; text: string; isChanged: boolean; className?: string }) {
  return <div className={`grid grid-cols-[1fr_8rem] gap-x-3 ${className}`}><dt>{label}</dt><dd className="text-ink"><Changed is={isChanged}>{text}</Changed></dd></div>;
}

/** Marks what the visitor changed, in colour and for screen readers. */
function Changed({ is, children }: { is: boolean; children: ReactNode }) {
  if (!is) return children;
  return <mark className="rounded-xs bg-held-fill box-decoration-clone px-1 text-ink">{children}<span className="sr-only"> (changed)</span></mark>;
}
