/**
 * A new policy on its way to going live. Asha pastes the text and Claude sorts its sentences, the draft is tested on
 * past invoices without any AI, and Farhan approves it. Only then do new checks use it.
 */
import { query } from "../db/client";
import { listPolicyVersions, markTested, publishDraft, saveDraft } from "../db/policies";
import { listPastDecisions } from "../db/runs";
import type { Workspace } from "../db/workspace";
import { personFor } from "../people";
import { maxPolicyCostMicroUsd, readPolicy, type PolicyDraft } from "../reading";
import { evaluate } from "../rules";
import { ruleInfo } from "../rules/catalog";
import type { Decision, Facts, PolicySettings, RuleId } from "../types";
import type { PolicyPage, PolicyTest, PolicyVersionView } from "../views";
import { ServiceError } from "./errors";
import { usesTestReader } from "./reader";
import { SAMPLE_POLICY } from "./sample-policy";
import { withinBudget } from "./spending";

/** The screen adds the full stop, as it does for every other effect. */
const ALWAYS_ON = "This check is always on, and no policy can switch it off";

export async function policyPage(ws: string, test: PolicyTest | null = null): Promise<PolicyPage> {
  const versions = await listPolicyVersions(query, ws);
  return {
    live: versions.find((one) => one.status === "live")!,
    draft: versions.find((one) => one.status === "draft") ?? null,
    versions,
    test,
    sample: SAMPLE_POLICY,
  };
}

export async function draftPolicy(workspace: Workspace, text: string): Promise<PolicyPage> {
  const draft = await sortSentences(workspace, text);
  const sentences = draft.sentences.map((one) => (one.status === "always_on" && !one.effect ? { ...one, effect: ALWAYS_ON } : one));
  await saveDraft(workspace.id, { ...draft, sentences, sourceText: text, authorId: personFor("ap_reviewer").id });
  return policyPage(workspace.id);
}

async function sortSentences(workspace: Workspace, text: string): Promise<PolicyDraft> {
  if (usesTestReader()) return (await import("../../tests/support/truth")).truePolicy(text);
  return (await withinBudget(workspace, maxPolicyCostMicroUsd(text), () => readPolicy(text))).draft;
}

/** Decides every past invoice again from the facts stored with it, with only the settings replaced. The invoices themselves don't change. */
export async function testPolicy(ws: string, draftId: string): Promise<PolicyPage> {
  const draft = requireDraft(await policyPage(ws), draftId);
  const past = (await listPastDecisions(query, ws)).map((one) => {
    const facts = { ...one.facts, settings: draft.settings };
    return { ...one, facts, decision: evaluate(facts) };
  });
  const changes = past.filter((one) => one.decision.outcome !== one.outcome).map(({ runId, invoiceNumber, vendorName, total, outcome, decision, isHistory }) =>
    ({ runId, invoiceNumber, vendorName, total, before: outcome, after: decision.outcome, sentence: decision.sentence, isHistory }));
  await markTested(query, ws, draftId);
  return policyPage(ws, { tested: past.length, history: past.filter((one) => one.isHistory).length, changes, untested: rulesNotReached(draft, past) });
}

/**
 * Old decisions keep the version they were made under. There is one draft at a time and only a draft can go live, so
 * if another version went live after this one was tested, this one is no longer the draft and is refused.
 */
export async function approvePolicy(ws: string, draftId: string): Promise<PolicyPage> {
  const draft = requireDraft(await policyPage(ws), draftId);
  if (!draft.tested) throw new ServiceError(409, "Test this draft on past invoices first.");
  if (!(await publishDraft(ws, draftId, personFor("finance_lead").id))) throw draftIsGone();
  return policyPage(ws);
}

function requireDraft({ draft }: PolicyPage, id: string): PolicyVersionView {
  if (draft?.id !== id) throw draftIsGone();
  return draft;
}

const draftIsGone = () => new ServiceError(409, "This draft was replaced or already approved. Reload the page to see the current one.");

type Past = { facts: Facts; decision: Decision };

/** For each setting: the rule it belongs to, and whether a past invoice reached it. */
const REACHED: Record<keyof PolicySettings, { rule: RuleId; by: (past: Past) => boolean }> = {
  smallPriceRisePct: { rule: "R8s", by: ({ decision }) => decision.ledger.acceptedPriceRise > 0 },
  smallPriceRisePerPo: { rule: "R8s", by: ({ decision }) => decision.ledger.acceptedPriceRise > 0 },
  missingPo: { rule: "R7s", by: ({ facts }) => !facts.reading.poNumber.value },
  financeSignoffAbove: { rule: "R12", by: ({ decision }) => wasTriggered(decision, "R12") },
  maxInvoiceAgeDays: { rule: "R13", by: ({ decision }) => wasTriggered(decision, "R13") },
};

function wasTriggered({ checks }: Decision, rule: RuleId): boolean {
  return checks.some((check) => check.rule === rule && (check.status === "fail" || check.status === "note"));
}

function rulesNotReached({ from }: PolicyVersionView, past: Past[]): string[] {
  const names = Object.entries(REACHED)
    .filter(([setting, { by }]) => from[setting as keyof PolicySettings] === "policy" && !past.some(by))
    .map(([, { rule }]) => ruleInfo(rule).name);
  return [...new Set(names)];
}
