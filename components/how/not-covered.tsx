/** What was left out on purpose. A real accounts team would need these. */
import { Icon } from "@/components/icons";

const NOT_COVERED = [
  "Paying. AP Clerk stops at approved for payment",
  "TDS (tax deducted at source), advances and reverse charge",
  "Matching with GSTR-2B, the tax office's own list of our purchases",
  "Checking the QR code on e-invoices",
  "Posting invoices or credit notes to a ledger",
  "Foreign currency",
  "Collecting invoices from a real mailbox",
  "Real logins. The people here are simulated",
];

export function NotCovered() {
  return (
    <ul className="grid gap-x-8 gap-y-2 p-4 md:grid-cols-2">
      {NOT_COVERED.map((item) => <li key={item} className="flex gap-2.5"><Icon name="dash" size={14} className="mt-[3px] text-ink-faint" />{item}</li>)}
    </ul>
  );
}
