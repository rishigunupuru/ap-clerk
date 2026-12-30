/**
 * Small builders used by every rule, so all checks and questions have the same shape.
 * A failing check must always bring a question: every stopped invoice has a way forward.
 */
import { personFor } from "../people";
import type { Action, Check, CheckStatus, Choice, Paise, Question, Role, RuleId } from "../types";
import { ruleInfo } from "./catalog";

export interface RuleResult {
  check: Check;
  question: Question | null;
}

interface Details {
  expected?: string;
  found?: string;
  atRisk?: Paise;
}

function check(rule: RuleId, status: CheckStatus, sentence: string, details: Details): Check {
  const { expected = null, found = null, atRisk = null } = details;
  return { rule, name: ruleInfo(rule).name, status, sentence, expected, found, atRisk };
}

export function pass(rule: RuleId, sentence: string, details: Details = {}): RuleResult {
  return { check: check(rule, "pass", sentence, details), question: null };
}

/** Passes, with something worth telling a person. */
export function note(rule: RuleId, sentence: string, details: Details = {}): RuleResult {
  return { check: check(rule, "note", sentence, details), question: null };
}

export function notRun(rule: RuleId, reason: string): RuleResult {
  return { check: check(rule, "not_run", reason, {}), question: null };
}

export function fail(rule: RuleId, sentence: string, ask: { role: Role; text: string; choices: Choice[] }, details: Details = {}): RuleResult {
  return {
    check: check(rule, "fail", sentence, details),
    question: { rule, role: ask.role, personId: personFor(ask.role).id, text: ask.text, choices: ask.choices },
  };
}

export function choice(label: string, action: Action, tone: Choice["tone"] = "main", needsReason = false): Choice {
  return { label, action, needsReason, tone };
}

export function rejectChoice(label: string, why: Extract<Action, { type: "reject" }>["why"], needsReason = false): Choice {
  return choice(label, { type: "reject", why }, "danger", needsReason);
}
