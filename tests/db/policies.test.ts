/** Policy versions: one live, one draft, and an author can't approve their own. */
import { expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../../lib/demo/data";
import { query } from "../../lib/db/client";
import { listPolicyVersions, livePolicy, publishDraft, saveDraft } from "../../lib/db/policies";
import type { NewPolicy } from "../../lib/db/policies";
import { newWorkspace } from "./samples";
import { setUpTestDatabase } from "./test-database";

setUpTestDatabase("policies");

const strict: NewPolicy = {
  settings: { ...DEFAULT_SETTINGS, smallPriceRisePct: 1, maxInvoiceAgeDays: 90 },
  from: { smallPriceRisePct: "policy", smallPriceRisePerPo: "default", missingPo: "default", financeSignoffAbove: "default", maxInvoiceAgeDays: "policy" },
  sentences: [{ id: 1, text: "Reject invoices older than 90 days.", status: "applied", effect: "Oldest invoice accepted: 90 days" }],
  sourceText: "Reject invoices older than 90 days.",
  authorId: "asha", aiSource: "live",
};

it("starts with the default policy live", async () => {
  const ws = await newWorkspace();
  expect(await livePolicy(query, ws)).toMatchObject({ version: 1, status: "live", settings: DEFAULT_SETTINGS, author: null, approver: null });
});

it("replaces the draft, then makes it live and keeps the old version", async () => {
  const ws = await newWorkspace();
  const first = await saveDraft(ws, { ...strict, sourceText: "First try" });
  const second = await saveDraft(ws, strict);
  expect(await publishDraft(ws, first, "farhan")).toBe(false);

  await expect(publishDraft(ws, second, "asha")).rejects.toThrow("policy_versions_check");
  expect((await livePolicy(query, ws)).version).toBe(1);

  expect(await publishDraft(ws, second, "farhan")).toBe(true);
  expect(await livePolicy(query, ws)).toMatchObject({
    id: second, version: 2, author: { name: "Asha" }, approver: { name: "Farhan" },
    settings: strict.settings, from: strict.from, sentences: strict.sentences, sourceText: strict.sourceText,
  });
  expect((await listPolicyVersions(query, ws)).map((p) => [p.version, p.status])).toEqual([[2, "live"], [1, "old"]]);
});

it("survives two people saving a draft at the same moment", async () => {
  const ws = await newWorkspace();
  await Promise.all([saveDraft(ws, strict), saveDraft(ws, strict), saveDraft(ws, strict)]);
  expect((await listPolicyVersions(query, ws)).map((p) => [p.version, p.status])).toEqual([[2, "draft"], [1, "live"]]);
});
