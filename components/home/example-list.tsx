"use client";
/** The other examples, one line each. Each shows a different thing that goes wrong with invoices. */
import Link from "next/link";
import { Icon } from "@/components/icons";
import { Problem } from "@/components/notice";
import { useStartRun } from "@/lib/client/use-start-run";
import { EXAMPLES, type Example } from "@/lib/demo/examples";

const OTHERS = EXAMPLES.filter((example) => example.key !== "messy");
const ROW = "group grid w-full grid-cols-[1fr_16px] items-center gap-x-6 py-3 text-left disabled:cursor-progress";

export function ExampleList() {
  const { start, starting, problem } = useStartRun();
  return (
    <section aria-labelledby="examples-title">
      <h2 id="examples-title" className="mb-3 text-lg font-semibold">Or pick a problem to see</h2>
      {problem && <div className="mb-3"><Problem message={problem} /></div>}
      <ul className="border-t border-ink">
        {OTHERS.map((example) => (
          <li key={example.key} className="border-b border-rule">
            {example.opens === "order" ? (
              <Link href={`/orders/${example.poNumbers[0]}?example=${example.key}`} className={ROW}>
                <RowText example={example} isStarting={false} />
              </Link>
            ) : (
              <button type="button" className={ROW} disabled={starting !== null} onClick={() => start(example.key, { example: example.key })}>
                <RowText example={example} isStarting={starting === example.key} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function RowText({ example, isStarting }: { example: Example; isStarting: boolean }) {
  return (
    <>
      <span>
        <span className="block font-medium text-accent underline-offset-4 group-hover:underline">{example.title}</span>
        <span className="block text-sm text-ink-soft">{isStarting ? "Starting this example" : example.blurb}</span>
      </span>
      <Icon name={isStarting ? "working" : "chevron-right"} className="text-ink-faint group-hover:text-accent" />
    </>
  );
}
