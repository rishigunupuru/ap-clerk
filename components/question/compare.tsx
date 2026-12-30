/** The two values behind a question, side by side: what the invoice says and what our record says. */
import { Words } from "@/components/words";
import type { CheckView } from "@/lib/views";

export function Compare({ check }: { check: CheckView }) {
  const sides = [
    { label: "Invoice says", value: check.invoiceSays, note: check.invoiceNote },
    { label: "Our record says", value: check.recordSays, note: null },
  ];
  return (
    <dl className="mt-3 grid grid-cols-2 divide-x divide-rule rounded-md border border-rule bg-sunken">
      {sides.map(({ label, value, note }) => (
        <div key={label} className="min-w-0 px-3 py-2">
          <dt className="text-xs text-ink-faint">{label}</dt>
          <dd className="text-base font-medium wrap-anywhere"><bdi><Words>{value}</Words></bdi></dd>
          {note && <dd className="text-xs text-ink-faint">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}
