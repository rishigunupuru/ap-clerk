/** The seven stages as they are saved. The last five come from the decision: what each group of rules found, in one sentence. */
import { WAITING_STAGES } from "../client/stages";
import type { NewEvent } from "../db/events";
import { PEOPLE } from "../demo/data";
import type { Mime } from "../reading";
import { ruleInfo } from "../rules/catalog";
import type { Decision, Outcome, RuleId, Stage, StageKey, StageStatus } from "../types";
import { pageCount } from "./reading-words";

/** The rules behind each stage. The first one speaks for the stage when nothing is wrong. */
const RULES_OF: [StageKey, RuleId[]][] = [
  ["check_reading", ["R2", "R1"]],
  ["vendor", ["R3", "R4", "R5", "R6", "R6s"]],
  ["match", ["R9", "R7", "R7s", "R8", "R8s", "R9q", "R10"]],
  ["payment", ["R11", "R12", "R13"]],
];

/** The step where a rule is checked. */
export function stepOf(rule: RuleId): StageKey {
  return RULES_OF.find(([, rules]) => rules.includes(rule))![0];
}

export const OUTCOME_WORDS: Record<Outcome, string> = {
  approved: "Approved for payment", held: "Held", needs_review: "Needs review", blocked: "Blocked", rejected: "Rejected",
};

export function stage(key: StageKey, status: StageStatus, summary: string | null = null, ms: number | null = null): Stage {
  const { name } = WAITING_STAGES.find((one) => one.key === key)!;
  return { key, name, status, summary, ms };
}

export function receiveStage(mime: Mime, pages: number, bytes: number, ms: number): Stage {
  const kind = { "application/pdf": "PDF", "image/jpeg": "JPG", "image/png": "PNG" }[mime];
  return stage("receive", "done", `${kind}, ${pageCount(pages)}, ${Math.ceil(bytes / 1024)} KB.`, ms);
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
  // A person may reject a duplicate to close it, but nobody has to do anything.
  const next = decision.outcome === "blocked" ? " No one is asked, because a duplicate can't be approved."
    : person ? ` ${person.name}, ${person.title}, is asked next.` : "";
  return [...groups, stage("decide", "done", `${OUTCOME_WORDS[decision.outcome]}.${next}`, ms)];
}

/** The line on the timeline that says what the rules decided. */
export function decidedBy(decision: Decision): Omit<NewEvent, "runId"> {
  const who = decision.headline ? ruleInfo(decision.headline).name : "All checks";
  return { whoKind: "rule", who, text: decision.sentence };
}
