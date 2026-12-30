"use client";
/** The one main button on the first screen. It runs the messiest example. */
import { Button } from "@/components/button";
import { Problem } from "@/components/notice";
import { EXAMPLES } from "@/lib/demo/examples";
import { useStartRun } from "@/lib/client/use-start-run";

const MAIN = EXAMPLES.find((example) => example.key === "messy")!;

export function MainExample() {
  const { start, starting, problem } = useStartRun();
  return (
    <div className="mt-8 flex flex-col items-start gap-4">
      <div className="flex flex-col gap-x-5 gap-y-3 sm:flex-row sm:items-center">
        <Button tone="main" size="large" busy={starting !== null} onClick={() => start(MAIN.key, { example: MAIN.key })} className="self-start whitespace-nowrap">
          {starting ? "Starting the example" : "Run an example"}
        </Button>
        <p className="max-w-[42ch] text-sm text-ink-soft"><b className="font-medium text-ink">{MAIN.title}.</b> {MAIN.blurb}</p>
      </div>
      {problem && <Problem message={problem} />}
    </div>
  );
}
