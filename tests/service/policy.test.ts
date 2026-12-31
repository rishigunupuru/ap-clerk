/** A new policy: read, tested on past invoices, approved by someone else, and only then used. */
import { expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/demo/data";
import savedPolicy from "@/lib/demo/saved-policy.json";
import { splitSentences } from "@/lib/reading/policy";
import { SAMPLE_POLICY } from "@/lib/service/sample-policy";
import type { PolicyPage, PolicyVersionView } from "@/lib/views";
import { fileFor } from "../support/replay";
import { setUpServiceDatabase, setUpTestReader } from "../support/setup";
import { Visitor } from "../support/visitor";

setUpServiceDatabase("policy");
setUpTestReader();

const GONE = { status: 409, message: "This draft was replaced or already approved. Reload the page to see the current one." };
const draftOf = async (visitor: Visitor, text?: string) => {
  const { sample } = await visitor.get<PolicyPage>("/api/policy");
  return visitor.post<PolicyPage>("/api/policy/draft", { text: text ?? sample });
};
const approve = async (visitor: Visitor, id: string) => {
  await visitor.post("/api/policy/test", { id });
  return visitor.post<PolicyPage>("/api/policy/approve", { id });
};

it("the sample policy has one of everything", async () => {
  const { draft, live, test } = await draftOf(new Visitor());
  expect(draft).toMatchObject({
    version: 2, status: "draft", author: { name: "Asha" }, approver: null,
    settings: { smallPriceRisePct: 1, smallPriceRisePerPo: 200_000, missingPo: "reject", financeSignoffAbove: 10_000_000, maxInvoiceAgeDays: 180 },
  });
  expect(draft!.sentences.map((sentence) => sentence.status)).toEqual([
    "applied", "applied", "applied", "applied", "applied", "always_on", "always_on", "refused", "not_supported", "unclear",
  ]);
  expect(live.settings, "nothing has changed yet").toEqual(DEFAULT_SETTINGS);
  expect(test).toBeNull();
});

it("the saved reading of the sample policy, once there is one, belongs to today's sample", () => {
  if (savedPolicy === null) return; // Until a real one is made, a paused demo says that it is paused.
  const { sentences } = savedPolicy as unknown as PolicyVersionView;
  expect(sentences.map((sentence) => sentence.text)).toEqual(splitSentences(SAMPLE_POLICY));
});

it("testing shows what would have ended differently, and changes nothing", async () => {
  const visitor = new Visitor();
  const [messy] = await visitor.example("messy");
  const [clean] = await visitor.example("clean");
  await visitor.act(messy.id, { type: "confirm_po", poNumber: "PO-2011" });
  const { draft } = await draftOf(visitor);
  const before = [await visitor.run(messy.id), await visitor.run(clean.id)];

  const { test } = await visitor.post<PolicyPage>("/api/policy/test", { id: draft!.id });
  expect({ ...test, changes: test!.changes.filter((one) => !one.isHistory) }).toEqual({
    tested: 7, history: 5,
    changes: [
      { runId: messy.id, invoiceNumber: "NOS-360", vendorName: "Nimbus Office Systems Pvt Ltd", total: 8_968_000, before: "approved", after: "rejected", isHistory: false,
        sentence: "No order number (PO) is printed, and the policy says to reject these. The supplier can send it again with the PO number." },
      { runId: clean.id, invoiceNumber: "DF/2612", vendorName: "Deccan Fasteners Pvt Ltd", total: 12_036_000, before: "approved", after: "needs_review", isHistory: false,
        sentence: "₹1,20,360 is above ₹1,00,000, so the finance lead must sign it off." },
    ],
    untested: ["Small price difference", "Invoice age"],
  });
  expect([await visitor.run(messy.id), await visitor.run(clean.id)]).toEqual(before);
});

it("a new visitor can test a policy at once, on the starting queue and the sample history", async () => {
  const visitor = new Visitor("examples");
  const { draft } = await draftOf(visitor, "Invoices above ₹1,00,000 need the finance lead.");
  const { test } = await visitor.post<PolicyPage>("/api/policy/test", { id: draft!.id });
  expect(test).toMatchObject({ tested: 14, history: 5, untested: [] });
  expect(test!.changes.map((one) => [one.invoiceNumber, one.before, one.after, one.isHistory])).toEqual([
    ["CFS/041", "approved", "needs_review", true], ["CFS/058", "approved", "needs_review", true],
    ["NOS-310", "approved", "needs_review", true], ["INV-1987", "approved", "needs_review", true],
    ["DF/2612", "approved", "needs_review", false],
  ]);
  expect(test!.changes[0].sentence).toBe("₹3,54,000 is above ₹1,00,000, so the finance lead must sign it off.");
});

it("asking for a check is not the same as asking for an exception", async () => {
  const { draft } = await draftOf(new Visitor());
  expect(draft!.sentences.slice(5, 8).map(({ text, status, effect }) => [text, status, effect])).toEqual([
    ["The same invoice must never be approved twice.", "always_on", "This check is always on, and no policy can switch it off"],
    ["Every invoice must show the supplier's GSTIN.", "always_on", "This check is always on, and no policy can switch it off"],
    ["For regular suppliers, invoices may be approved before the goods arrive.", "refused", "Goods must arrive first, and no policy can change that"],
  ]);
});

it("a second policy keeps every limit it doesn't mention, and names the ones it loosens", async () => {
  const visitor = new Visitor();
  const { draft: first } = await draftOf(visitor);
  const { live } = await approve(visitor, first!.id);

  const harmless = await draftOf(visitor, "The same invoice must never be approved twice.");
  expect(harmless.draft).toMatchObject({ settings: live.settings, from: live.from });
  expect(harmless.loosens).toEqual([]);

  const looser = await draftOf(visitor, "Buyers may accept a price up to 2% above the purchase order.");
  expect(looser.draft!.settings).toEqual({ ...live.settings, smallPriceRisePct: 2 });
  expect(looser.draft!.sentences[0].effect).toBe("Small price rise: up to 2%, looser than now");
  expect(looser.loosens).toEqual(["smallPriceRisePct"]);
  expect((await approve(visitor, looser.draft!.id)).loosens, "nothing is left to approve").toEqual([]);
});

it("goes live only when a different person approves it, and old decisions keep their version", async () => {
  const visitor = new Visitor();
  const [clean] = await visitor.example("clean");
  const { draft } = await draftOf(visitor);
  const { live, draft: left, versions } = await approve(visitor, draft!.id);
  expect(live).toMatchObject({ id: draft!.id, version: 2, status: "live", author: { name: "Asha" }, approver: { name: "Farhan" } });
  expect(left).toBeNull();
  expect(versions).toMatchObject([{ version: 2, status: "live" }, { version: 1, status: "old" }]);

  // Checked before the policy, so it stays approved, even when someone checks it again.
  await visitor.post(`/api/runs/${clean.id}/recheck`);
  expect(await visitor.run(clean.id)).toMatchObject({ outcome: "approved", policyVersion: 1 });

  const next = await visitor.upload(await fileFor("december-housekeeping"));
  expect(next).toMatchObject({ outcome: "approved", policyVersion: 2 });
  const large = await visitor.upload(await fileFor("H5")); // ₹56,700: below the limit
  expect(large.outcome).toBe("approved");
  const [messy] = await visitor.example("messy");
  expect(messy).toMatchObject({ outcome: "rejected", decision: { headline: "R7s", question: null }, policyVersion: 2 });
});

it("an invoice above the new limit waits for the finance lead, who can sign it off", async () => {
  const visitor = new Visitor();
  const { draft } = await draftOf(visitor);
  await approve(visitor, draft!.id);
  const [run] = await visitor.example("clean");
  expect(run).toMatchObject({ outcome: "needs_review", decision: { headline: "R12" }, acting: { name: "Farhan" }, firstApproval: null });
  expect((await visitor.act(run.id, { type: "finance_signoff" })).run.outcome).toBe("approved");
});

it("a draft can't be approved before it was tested, and a new draft must be tested again", async () => {
  const visitor = new Visitor();
  const UNTESTED = { status: 409, message: "Test this draft on past invoices first." };
  const { draft: first } = await draftOf(visitor);
  expect(await visitor.refused("/api/policy/approve", { id: first!.id })).toEqual(UNTESTED);
  await visitor.post("/api/policy/test", { id: first!.id });
  expect((await visitor.get<PolicyPage>("/api/policy")).draft!.tested, "still known after a reload").toBe(true);
  const { draft: second } = await draftOf(visitor);
  expect(await visitor.refused("/api/policy/approve", { id: second!.id })).toEqual(UNTESTED);
});

it("a draft that was replaced or already approved can't be tested or approved", async () => {
  const visitor = new Visitor();
  const { draft: first } = await draftOf(visitor);
  await visitor.post("/api/policy/test", { id: first!.id });
  const { draft: second } = await draftOf(visitor, "Buyers may accept a price up to 1% above the purchase order.");
  expect(await visitor.refused("/api/policy/approve", { id: first!.id })).toEqual(GONE);
  expect(await visitor.refused("/api/policy/test", { id: first!.id })).toEqual(GONE);

  await visitor.post("/api/policy/test", { id: second!.id });
  const press = () => visitor.send("POST", "/api/policy/approve", { id: second!.id });
  expect((await Promise.all([press(), press()])).map((response) => response.status).sort()).toEqual([200, 409]);
  expect((await visitor.get<PolicyPage>("/api/policy")).live.id).toBe(second!.id);
});

it("one visitor's policy never reaches another", async () => {
  const [one, other] = [new Visitor(), new Visitor()];
  const { draft } = await draftOf(one);
  expect(await other.refused("/api/policy/approve", { id: draft!.id })).toEqual(GONE);
  await approve(one, draft!.id);
  expect((await other.get<PolicyPage>("/api/policy")).live.version).toBe(1);
});
