/** Turns a decision into the last five of the seven stages: what each group of rules found, in one sentence. */
import { WAITING_STAGES } from "../client/stages";
import { PEOPLE } from "../demo/data";
import type { Decision, Outcome, RuleId, Stage, StageKey, StageStatus } from "../types";

/** The rules behind each stage. The first one speaks for the stage when nothing is wrong. */
const RULES_OF: [StageKey, RuleId[]][] = [
  ["check_reading", ["R2", "R1"]],
  ["vendor", ["R3", "R4", "R5", "R6", "R6s"]],
  ["match", ["R9", "R7", "R7s", "R8", "R8s", "R9q", "R10"]],
  ["payment", ["R11", "R12", "R13"]],
];

export const OUTCOME_WORDS: Record<Outcome, string> = {
  approved: "Approved for payment", held: "Held", needs_review: "Needs review", blocked: "Blocked", rejected: "Rejected",
};

export function stage(key: StageKey, status: StageStatus, summary: string | null = null, ms: number | null = null): Stage {
  const { name } = WAITING_STAGES.find((one) => one.key === key)!;
  return { key, name, status, summary, ms };
}

/** The rules together take about a millisecond, so the time spent on records is shown at the last stage. */
export function checkStages(decision: Decision, ms: number): Stage[] {
  const groups = RULES_OF.map(([key, rules]) => {
    const checks = rules.map((rule) => decision.checks.find((check) => check.rule === rule)!);
    const failed = decision.failed.filter((rule) => rules.includes(rule));
    if (failed.length > 0) {
      const first = checks.find((check) => check.rule === failed[0])!;
      const more = failed.length === 1 ? "" : ` And ${failed.length - 1} more.`;
      return stage(key, "attention", first.sentence + more, 0);
    }
    const ran = checks.find((check) => check.status !== "not_run");
    return ran ? stage(key, "done", ran.sentence, 0) : stage(key, "skipped", checks[0].sentence, 0);
  });
  const person = PEOPLE.find((one) => one.id === decision.question?.personId);
  const next = person ? ` ${person.name}, ${person.title}, is asked next.` : "";
  return [...groups, stage("decide", "done", `${OUTCOME_WORDS[decision.outcome]}.${next}`, ms)];
}
