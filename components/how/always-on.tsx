/** The checks that no policy can switch off. Shown on the Policy page and on "How it works". */
import { Icon } from "@/components/icons";

const ALWAYS_ON = [
  "Exact and possible duplicates",
  "Bank account against our record",
  "Goods or work received before approval",
  "Money left on the order",
  "Supplier, tax number and required fields",
  "A person for every price rise",
  "A missing PO number is confirmed by a person or rejected",
  "Two different people where two are needed",
];

export function AlwaysOn({ className = "" }: { className?: string }) {
  return (
    <ul className={`grid gap-2 ${className}`}>
      {ALWAYS_ON.map((check) => <li key={check} className="flex gap-2.5"><Icon name="lock" size={14} className="mt-[3px] text-ink-faint" />{check}</li>)}
    </ul>
  );
}
