/** Why an answer wasn't recorded. When the question itself changed meanwhile, a button loads the new one. */
import { Button } from "@/components/ui/button";
import { Banner } from "@/components/ui/banner";
import type { AnswerProblem } from "@/lib/client/use-answer";

export function AnswerProblemNote({ problem, onReload }: { problem: AnswerProblem; onReload: () => void }) {
  return (
    <Banner kind="problem" title="Your answer wasn't recorded" className="mt-4" end={problem.isOutOfDate && <Button size="small" icon="refresh" onClick={onReload}>Show the latest</Button>}>
      {problem.message}
    </Banner>
  );
}
