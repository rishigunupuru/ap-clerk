/**
 * The frame of the invoice page. It is the same while the invoice runs and afterwards, so nothing jumps when the result arrives.
 * On a wide screen the invoice stays in view on the left. On a narrow one it comes after the question.
 */
import type { ComponentProps, ReactNode } from "react";
import { PageHeader } from "@/components/shell/page-header";

type HeaderProps = Pick<ComponentProps<typeof PageHeader>, "title" | "status" | "facts" | "actions">;

interface RunLayoutProps extends HeaderProps {
  /** The seven steps. */
  tracker: ReactNode;
  /** What the last answer or delivery changed. */
  notice?: ReactNode;
  /** The question, the result, or what is happening now. */
  decision: ReactNode;
  invoice: ReactNode;
  details?: ReactNode;
}

export function RunLayout({ tracker, notice, decision, invoice, details, ...header }: RunLayoutProps) {
  return (
    <>
      <PageHeader {...header} back={{ href: "/invoices", label: "Back to all invoices" }} />
      {tracker}
      {notice}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[min(27rem,37.5%)_minmax(0,1fr)] xl:grid-rows-[auto_1fr]">
        <div className="xl:col-start-2">{decision}</div>
        <div className="self-start xl:sticky xl:top-17 xl:col-start-1 xl:row-span-2 xl:row-start-1">{invoice}</div>
        <div className="space-y-4 xl:col-start-2">{details}</div>
      </div>
    </>
  );
}
