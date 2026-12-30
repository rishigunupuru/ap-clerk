"use client";
/** Seven invoices to try. A click starts the example and opens its page, where the seven steps run live. */
import Link from "next/link";
import { Icon, type IconName } from "@/components/icons";
import { Banner } from "@/components/ui/banner";
import { Card, CardHeader } from "@/components/ui/card";
import { useStartRun } from "@/lib/client/use-start-run";
import { EXAMPLES, type Example } from "@/lib/demo/examples";

const ICONS: Record<string, IconName> = { messy: "scan", delivery: "package", duplicate: "copy", split: "scale", short: "package-x", bank: "bank", clean: "check-circle" };

const ROW = "group grid w-full grid-cols-[1.75rem_1fr_1rem] items-center gap-2.5 px-4 py-2.25 text-left hover:bg-sunken focus-visible:-outline-offset-2 disabled:cursor-progress";

export function GuidedExamples({ className = "" }: { className?: string }) {
  const { start, starting, problem } = useStartRun();
  return (
    <Card className={`overflow-hidden ${className}`}>
      <CardHeader title="Guided examples" note="Six common problems and one clean invoice" />
      {problem && <Banner kind="problem" className="mx-4 mb-3">{problem}</Banner>}
      {/* Between a phone and a very wide screen the card has room for two columns. The seventh example takes the last row. */}
      <ul className="md:max-[87.5rem]:grid md:max-[87.5rem]:grid-cols-2">
        {EXAMPLES.map((example) => (
          <li key={example.key} className="border-t border-rule md:max-[87.5rem]:last:col-span-2 md:max-[87.5rem]:even:border-l">
            {/* Three invoices belong to one order, so that example opens the order, which starts them. */}
            {example.opens === "order" ? <Link href={`/orders/${example.poNumbers[0]}?example=${example.key}`} className={ROW}><RowContents example={example} isStarting={false} /></Link> : (
              <button type="button" className={ROW} disabled={starting !== null} aria-busy={starting === example.key || undefined} onClick={() => start(example.key, { example: example.key })}>
                <RowContents example={example} isStarting={starting === example.key} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function RowContents({ example: { key, title, note }, isStarting }: { example: Example; isStarting: boolean }) {
  return (
    <>
      <span className="grid size-7 place-items-center rounded-md border border-rule bg-sheet text-ink-soft group-hover:border-accent-line group-hover:text-accent"><Icon name={ICONS[key]} /></span>
      <span>
        <span className="block leading-4.5 font-medium">{title}</span>
        <span className="block text-xs text-ink-faint">{note}</span>
      </span>
      <Icon name={isStarting ? "working" : "chevron-right"} className="text-ink-ghost group-hover:text-accent" />
    </>
  );
}
