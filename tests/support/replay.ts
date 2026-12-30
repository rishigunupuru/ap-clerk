/**
 * Plays a scenario from lib/demo/scenarios.ts through the real services and the real database, the way the app would:
 * invoices are uploaded as files, people answer questions, deliveries are previewed and then saved.
 */
import { randomUUID } from "node:crypto";
import { query } from "../../lib/db/client";
import { addServiceConfirmation } from "../../lib/db/receipts";
import { createWorkspace, type Workspace } from "../../lib/db/workspace";
import { PEOPLE } from "../../lib/demo/data";
import { EXAMPLES } from "../../lib/demo/examples";
import { LAST_DELIVERY, type Expected, type Misread, type Scenario, type Step } from "../../lib/demo/scenarios";
import { SPECS } from "../../lib/demo/specs";
import { act, recheck } from "../../lib/service/actions";
import { previewDelivery, recordDelivery } from "../../lib/service/deliveries";
import { ServiceError } from "../../lib/service/errors";
import { receive } from "../../lib/service/intake";
import { processAll } from "../../lib/service/pipeline";
import { approvePolicy, draftPolicy, testPolicy } from "../../lib/service/policy";
import { runView } from "../../lib/service/views/run";
import type { Outcome, PolicySettings, RuleId } from "../../lib/types";
import type { DeliveryInput } from "../../lib/views";
import { drawInvoice, sampleFile } from "../../lib/reading/test-reader";

export interface Finding {
  /** Which step of the scenario, counted from 1. */
  step: number;
  invoice: string;
  expected: Expected;
  got: { outcome: Outcome | null; headline: RuleId | null; failed: RuleId[] };
}

export async function newVisitor(pool: Workspace["pool"] = "testing"): Promise<Workspace> {
  const workspace = { id: randomUUID(), kind: "test" as const, pool };
  await createWorkspace(workspace.id, workspace.kind, workspace.pool);
  return workspace;
}

/** Scans can't be drawn, so their sample files are used. */
export async function fileFor(specKey: string, misread?: Misread): Promise<Uint8Array> {
  const sample = EXAMPLES.flatMap((example) => example.files).find((file) => file.specKey === specKey);
  return SPECS[specKey].scan ? sampleFile(sample!.path) : drawInvoice(SPECS[specKey], misread);
}

/** Uploads one invoice, waits until it is finished and returns its id. */
export async function upload(workspace: Workspace, specKey: string, misread?: Misread): Promise<string> {
  const bytes = await fileFor(specKey, misread);
  const received = await receive(workspace, { upload: { fileName: `${specKey}.pdf`, mime: "application/pdf", bytes } });
  await processAll(workspace, received, () => {});
  return received[0].runId;
}

export async function saveDelivery(ws: string, delivery: DeliveryInput) {
  const { token } = await previewDelivery(ws, delivery);
  return recordDelivery(ws, delivery, token);
}

/** Runs every step and returns what each expected invoice really ended as. Throws when a step itself goes wrong. */
export async function replay({ steps }: Scenario): Promise<Finding[]> {
  const workspace = await newVisitor();
  const ws = workspace.id;
  const runs = new Map<string, string>();
  const findings: Finding[] = [];
  let lastGrn = "";

  for (const [i, step] of steps.entries()) {
    if (step.do === "submit") runs.set(step.as ?? step.spec, await upload(workspace, step.spec, step.misread));
    if (step.do === "recheck") await recheck(ws, runs.get(step.invoice)!);
    if (step.do === "seed") await addServiceConfirmation(query, ws, step.confirmation);
    if (step.do === "settings") await changeSettings(workspace, step.change, step.refused ?? false);
    if (step.do === "deliver") lastGrn = (await deliver(ws, step)) ?? lastGrn;
    if (step.do === "act") await answer(ws, step, runs, lastGrn);

    let expected = "expect" in step ? step.expect : {};
    if (step.do === "race") {
      const ids = await Promise.all(step.specs.map((spec) => upload(workspace, spec)));
      step.specs.forEach((spec, n) => runs.set(spec, ids[n]));
      const [first, second] = step.specs;
      const firstWon = (await runView(ws, ids[0])).outcome === step.winner.outcome;
      expected = { [first]: firstWon ? step.winner : step.loser, [second]: firstWon ? step.loser : step.winner };
    }
    for (const [invoice, result] of Object.entries(expected)) {
      const { outcome, decision } = await runView(ws, runs.get(invoice)!);
      findings.push({ step: i + 1, invoice, expected: result, got: { outcome, headline: decision?.headline ?? null, failed: decision?.failed ?? [] } });
    }
  }
  return findings;
}

export function isRight({ expected, got }: Finding): boolean {
  return got.outcome === expected.outcome && got.headline === expected.headline
    && (expected.alsoFails ?? []).every((rule) => got.failed.includes(rule));
}

/** Sends the answer without saying who gives it, and checks that the server chose the right person. */
async function answer(ws: string, step: Extract<Step, { do: "act" }>, runs: Map<string, string>, lastGrn: string): Promise<void> {
  let { action } = step;
  if (action.type === "assign_delivery" && action.grn === LAST_DELIVERY) action = { ...action, grn: lastGrn };
  if (action.type === "replace_earlier") action = { ...action, runId: runs.get(action.runId)! };
  const runId = runs.get(step.invoice)!;
  const { run } = await act(ws, runId, action, (await runView(ws, runId)).attempts.length);
  const person = PEOPLE.find((one) => one.id === step.by)!;
  const who = run.timeline.findLast((item) => item.whoKind === "person")?.who;
  if (who !== `${person.name}, ${person.title}`) throw new Error(`${person.name} should have answered, but it was ${who}`);
}

async function deliver(ws: string, { delivery, refused }: Extract<Step, { do: "deliver" }>): Promise<string | null> {
  if (!refused) return (await saveDelivery(ws, delivery)).grn;
  const wasRefused = await saveDelivery(ws, delivery).then(() => false, (error) => error instanceof ServiceError || Promise.reject(error));
  if (!wasRefused) throw new Error("This delivery should have been refused");
  return null;
}

/** A setting can only be changed by a policy that someone writes and someone else approves. */
async function changeSettings(workspace: Workspace, change: Partial<PolicySettings>, refused: boolean): Promise<void> {
  const text = change.smallPriceRisePct !== undefined
    ? `Buyers may accept a price up to ${change.smallPriceRisePct}% above the purchase order.`
    : `Price rises up to Rs ${(change.smallPriceRisePerPo! / 100).toLocaleString("en-IN")} on one order are fine.`;
  const { draft, live } = await draftPolicy(workspace, text);
  const [[name, value]] = Object.entries(change) as [keyof PolicySettings, number][];
  const wasApplied = draft!.settings[name] === value;
  if (wasApplied === refused) throw new Error(`"${text}" should ${refused ? "not " : ""}have been applied`);
  if (refused && draft!.settings[name] !== live.settings[name]) throw new Error("A refused setting must stay as it was");
  await testPolicy(workspace.id, draft!.id);
  await approvePolicy(workspace.id, draft!.id);
}
