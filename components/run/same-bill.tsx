/** A duplicate next to the invoice it copies, so anyone can see that it is the same bill. */
import Link from "next/link";
import type { ReactNode } from "react";
import { formatDate } from "@/lib/client/format";
import { formatRupees } from "@/lib/money";
import { indiaDate } from "@/lib/service/clock";
import type { OriginalInvoice, RunDetail } from "@/lib/views";

export function SameBill({ run, original }: { run: RunDetail; original: OriginalInvoice }) {
  const { reading, decision } = run;
  const dateOf = (date: string | null | undefined) => (date ? formatDate(date) : "Not printed");
  const total = reading?.total.value ?? null;
  // An invoice from the sample history was never checked here, so it has no page.
  const name = original.invoiceNumber ?? "No number";
  const link = original.isHistory ? name : <Link href={`/runs/${original.runId}`} className="text-accent hover:underline">{name}</Link>;
  const rows: [string, ReactNode, ReactNode][] = [
    ["Number", <bdi key="number">{reading?.invoiceNumber.value ?? "No number"}</bdi>, link],
    ["Amount", total === null ? "No total" : formatRupees(total), formatRupees(original.total)],
    ["Dated", dateOf(reading?.invoiceDate.value), dateOf(original.invoiceDate)],
    ["Order", decision?.poNumber ?? "Not printed", original.poNumber ?? "Not printed"],
    ["Status", "Blocked", original.approvedAt ? `Approved ${formatDate(indiaDate(original.approvedAt))}` : "Still open"],
  ];
  const isWrittenDifferently = Boolean(original.invoiceNumber && reading?.invoiceNumber.value && original.invoiceNumber !== reading.invoiceNumber.value);
  return (
    <>
      <table className="mt-3 w-full table-fixed overflow-hidden rounded-md border-separate border-spacing-0 border border-rule text-left">
        <thead className="bg-sunken text-xs text-ink-faint">
          <tr><th className="w-20 px-3 py-1.5 sm:w-24" aria-label="Detail" /><th scope="col" className="px-3 py-1.5 font-medium">This invoice</th><th scope="col" className="px-3 py-1.5 font-medium">The first one</th></tr>
        </thead>
        <tbody>
          {rows.map(([label, here, there]) => (
            <tr key={label} className="wrap-anywhere *:border-t *:border-rule *:px-3 *:py-1.5">
              <th scope="row" className="font-normal text-ink-soft">{label}</th>
              <td className="font-medium">{here}</td>
              <td className="font-medium">{there}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {isWrittenDifferently && <p className="mt-2 text-ink-soft">The number is written differently, so looking for the exact number would have missed it.</p>}
    </>
  );
}
