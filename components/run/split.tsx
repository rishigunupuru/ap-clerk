/**
 * The layout of the invoice page. On a wide screen: the outcome and the invoice on the left, what to do next and the evidence on the right.
 * On a phone it is one column, in this order: outcome, what to do next, invoice, evidence.
 */
import type { ReactNode } from "react";

interface SplitProps {
  outcome: ReactNode;
  /** The question someone has to answer, or the progress while it is running. */
  next: ReactNode;
  invoice: ReactNode;
  evidence?: ReactNode;
}

export function Split({ outcome, next, invoice, evidence }: SplitProps) {
  // "contents" removes the two column boxes on a phone, so the four parts can be put in a different order.
  return (
    <div className="flex flex-col gap-8 lg:grid lg:grid-cols-[5fr_7fr] lg:gap-x-10 xl:gap-x-14">
      <div className="contents lg:block lg:space-y-8">
        <div className="order-1">{outcome}</div>
        <div className="order-3 lg:sticky lg:top-4">{invoice}</div>
      </div>
      <div className="contents lg:block lg:space-y-10">
        <div className="order-2 min-w-0 space-y-5">{next}</div>
        {evidence && <div className="order-4 min-w-0 space-y-10">{evidence}</div>}
      </div>
    </div>
  );
}
