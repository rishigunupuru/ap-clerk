/** The part of the invoice that the tricks change. It uses the same spec and sums as the PDF, so both always agree. */
import { printAmount, printDate, totalsOf, type InvoiceSpec } from "@/lib/demo/invoice-spec";

interface PrintedInvoiceProps {
  spec: InvoiceSpec;
  /** The honest version, to mark what is different. */
  original: InvoiceSpec;
}

export function PrintedInvoice({ spec, original }: PrintedInvoiceProps) {
  const now = totalsOf(spec);
  const before = totalsOf(original);
  const [line] = now.lines;
  const amounts = [
    { label: "Rate", value: line.price, old: before.lines[0].price },
    { label: "Before tax", value: now.taxable, old: before.taxable },
    { label: `GST ${spec.gstRate}%`, value: now.tax, old: before.tax },
    { label: "Total", value: now.total, old: before.total },
  ];

  return (
    <div className="border border-rule-strong bg-sheet text-sm">
      <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 border-b border-rule-strong px-4 py-3">
        <p className="font-semibold">{spec.supplier.name}</p>
        <p>Tax invoice {spec.number}, {printDate(spec)}</p>
      </div>
      <p className="border-b border-rule px-4 py-3">{line.description}, {line.qty} {line.unit}, order {spec.poNumber}</p>
      <dl className="px-4 py-2">
        {amounts.map(({ label, value, old }) => (
          <Row key={label} label={label} value={`Rs. ${printAmount(value)}`} old={value === old ? null : printAmount(old)} />
        ))}
        <Row label="Pay to account" value={spec.bankAccount} old={spec.bankAccount === original.bankAccount ? null : original.bankAccount} />
      </dl>
      {spec.hiddenText && (
        <p className="border-t border-dashed border-rule-strong px-4 py-3">
          <span className="block text-xs text-ink-soft">In tiny white letters, so people can&apos;t see it</span>
          <mark className="bg-accent-wash font-mono text-xs text-ink">{spec.hiddenText}</mark>
        </p>
      )}
    </div>
  );
}

function Row({ label, value, old }: { label: string; value: string; old: string | null }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-rule py-2 last:border-0">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="flex flex-wrap items-baseline justify-end gap-x-3 tabular-nums">
        {old && <span className="text-xs text-ink-soft"><span className="sr-only">Instead of </span><s>{old}</s></span>}
        {old ? <mark className="bg-accent-wash px-1 font-medium text-ink">{value}</mark> : <span className="font-medium">{value}</span>}
      </dd>
    </div>
  );
}
