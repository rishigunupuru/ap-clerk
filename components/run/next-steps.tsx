"use client";
/** Where to go after an invoice: send the same example again, see the next one, or go back to the start. */
import { useRouter } from "next/navigation";
import { Button, ButtonLink } from "@/components/button";
import { Problem } from "@/components/notice";
import { useStartRun } from "@/lib/client/use-start-run";
import { EXAMPLES } from "@/lib/demo/examples";
import { FOOL_KEY } from "@/lib/demo/fool";

interface NextStepsProps {
  exampleKey: string | null;
  /** True when nobody has a question to answer, so moving on is the main thing to do. */
  isMain: boolean;
}

export function NextSteps({ exampleKey, isMain }: NextStepsProps) {
  const router = useRouter();
  const { start, starting, problem } = useStartRun();
  if (exampleKey === FOOL_KEY) return <ButtonLink href="/fool" tone={isMain ? "main" : "quiet"}>Try another trick</ButtonLink>;
  if (!exampleKey) return <ButtonLink href="/" tone={isMain ? "main" : "quiet"}>Check another invoice</ButtonLink>;

  const next = EXAMPLES[(EXAMPLES.findIndex((example) => example.key === exampleKey) + 1) % EXAMPLES.length];

  function openNext() {
    if (next.opens === "order") router.push(`/orders/${next.poNumbers[0]}?example=${next.key}`);
    else start("next", { example: next.key });
  }

  return (
    <div className="space-y-3">
      <div className={`flex flex-wrap items-center ${isMain ? "gap-3" : "gap-x-5 gap-y-1"}`}>
        <Button tone={isMain ? "main" : "quiet"} busy={starting === "next"} disabled={starting !== null} onClick={openNext}>
          Next example: {next.title}
        </Button>
        <Button tone={isMain ? "plain" : "quiet"} busy={starting === "again"} disabled={starting !== null}
          onClick={() => start("again", { example: exampleKey, again: true })}>
          Send it again
        </Button>
      </div>
      {isMain && <p className="text-sm text-ink-soft">Sending the same invoice again shows how a repeat is caught.</p>}
      {problem && <Problem message={problem} />}
    </div>
  );
}
