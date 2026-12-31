/** The seven examples on the first screen, played through the API the way a visitor would, to the end. */
import { expect, it } from "vitest";
import { SAMPLE_TO_UPLOAD } from "@/lib/demo/examples";
import type { DashboardView, DeliveryPreview, MonthEndView } from "@/lib/views";
import { sampleFile } from "@/lib/reading/test-reader";
import { setUpServiceDatabase, setUpTestReader } from "../support/setup";
import { delivery, Visitor } from "../support/visitor";

setUpServiceDatabase("examples");
setUpTestReader();

it("messy: finds the order, a person confirms it, and it is approved", async () => {
  const visitor = new Visitor();
  const events = await visitor.start({ example: "messy" });
  const id = events[0].runId!;
  expect(events[0]).toEqual({ type: "run", runId: id, fileName: "NOS-360-scan.pdf", index: 0, count: 1 });
  const stages = events.flatMap((event) => (event.type === "stage" ? [`${event.stage.key} ${event.stage.status}`] : []));
  expect(stages).toEqual([
    "receive done", "read running", "read done", "check_reading running",
    "check_reading done", "vendor done", "match attention", "payment done", "decide done",
  ]);
  expect(events.at(-1)).toMatchObject({ type: "done", runId: id, state: "finished", outcome: "needs_review" });

  const asked = await visitor.run(id);
  expect(asked).toMatchObject({
    outcome: "needs_review", acting: { name: "Asha" }, order: null, exampleKey: "messy", policyVersion: 1,
    file: { name: "NOS-360-scan.pdf", mime: "application/pdf", pages: 1, url: `/api/runs/${id}/file` },
    vendor: { name: "Nimbus Office Systems Pvt Ltd", bankAccountEnding: "0033" },
  });
  expect(asked.stages.map((stage) => stage.summary)).toEqual([
    "PDF, 1 page, 138 KB.",
    "Read 1 page twice, because it is a scan. 1 line, ₹89,680 in total.",
    "Two readings of this scan agree on the key fields, and the sums add up to ₹89,680.",
    "Nimbus Office Systems Pvt Ltd is an approved supplier.",
    "No order number (PO) is printed. PO-2011 (Furniture for the meeting room) is the only open order that fits.",
    "The bank account matches our record (ending 0033).",
    "Needs review. Asha, Accountant, is asked next.",
  ]);

  const { run, alsoChanged } = await visitor.act(id, { type: "confirm_po", poNumber: "PO-2011" });
  expect(run).toMatchObject({ outcome: "approved", acting: null, order: { number: "PO-2011", usedBefore: 0 } });
  expect(run.order!.lines.map((line) => [line.ordered, line.accepted, line.billedBefore, line.thisInvoice]))
    .toEqual([[4, 4, 0, 4], [4, 4, 0, 4], [4, 4, 0, 4]]);
  expect(run.attempts.map((attempt) => [attempt.n, attempt.trigger, attempt.outcome]))
    .toEqual([[1, "The invoice arrived", "needs_review"], [2, "Asha confirmed the order is PO-2011", "approved"]]);
  expect(run.timeline.map((item) => [item.whoKind, item.who])).toEqual([
    ["system", "AP Clerk"], ["ai", "Claude"], ["rule", "Missing PO number"], ["person", "Asha, Accountant"], ["rule", "All checks"],
  ]);
  expect(alsoChanged).toEqual([]);
});

it("duplicate: no text says that someone is asked, because nobody is", async () => {
  const [run] = await new Visitor().example("duplicate");
  expect(run.outcome).toBe("blocked");
  expect(run.stages.at(-1)!.summary).toBe("Blocked. No one is asked, because a duplicate can't be approved.");
});

it("the sample to upload is approved for a new visitor, and blocked the second time", async () => {
  const visitor = new Visitor();
  const send = async () => visitor.upload(await sampleFile(SAMPLE_TO_UPLOAD.path), SAMPLE_TO_UPLOAD.name);
  expect(await send()).toMatchObject({ outcome: "approved", order: { number: "PO-2013" }, exampleKey: null });
  expect(await send()).toMatchObject({ outcome: "blocked", decision: { headline: "R6" } });
});

it("delivery: one truck, three invoices, and the preview promises exactly what saving does", async () => {
  const visitor = new Visitor();
  const started = await visitor.example("delivery");
  expect(started.map((run) => [run.reading!.invoiceNumber.value, run.outcome, run.decision!.headline])).toEqual([
    ["SBP-801", "held", "R9"], ["SBP-802", "held", "R9"], ["SBP-803", "held", "R11"],
  ]);

  const truck = delivery("PO-2015", 10_000, { challanNo: "SBP/DC/2207", challanQty: 10_000 });
  const preview = await visitor.post<DeliveryPreview>("/api/receipts/preview", truck);
  expect(preview.warnings).toEqual([]);
  expect(preview.invoices.map((one) => [one.invoiceNumber, one.before, one.after])).toEqual([
    ["SBP-801", "held", "approved"], ["SBP-802", "held", "approved"], ["SBP-803", "held", "held"],
  ]);
  expect((await visitor.order("PO-2015")).receipts, "a preview saves nothing").toEqual([]);
  expect((await visitor.run(started[0].id)).outcome).toBe("held");

  const result = await visitor.post<Awaited<ReturnType<Visitor["deliver"]>>>("/api/receipts", { ...truck, token: preview.token });
  expect(result.grn).toBe("GRN-3101");
  expect(result.changed).toEqual(preview.invoices.slice(0, 2));
  expect(result.order.lines[0]).toMatchObject({ accepted: 10_000, rejected: 0, billedApproved: 7_500 });
  expect(result.order.invoices.map((one) => [one.invoiceNumber, one.outcome])).toEqual([["SBP-803", "held"], ["SBP-802", "approved"], ["SBP-801", "approved"]]);

  // The third one: Asha calls the supplier, and Farhan agrees that it was a misprint.
  const third = started[2].id;
  const first = await visitor.act(third, { type: "bank_misprint", reason: "Called them, it is a typing mistake" });
  expect(first.run).toMatchObject({
    outcome: "held", acting: { name: "Farhan" },
    firstApproval: { person: { name: "Asha" }, actionLabel: "Pay the account in our records", reason: "Called them, it is a typing mistake" },
  });
  const second = await visitor.act(third, { type: "bank_misprint" });
  expect(second.run).toMatchObject({ outcome: "approved", firstApproval: null, vendor: { bankAccountEnding: "0022" } });
  expect((await visitor.order("PO-2015")).lines[0].billedApproved).toBe(10_000);
});

it("duplicate: blocked, and rejecting is the only way out", async () => {
  const visitor = new Visitor();
  const [run] = await visitor.example("duplicate");
  expect(run).toMatchObject({ outcome: "blocked", decision: { headline: "R6" }, acting: { name: "Asha" } });
  expect(run.decision!.question!.choices.map((choice) => choice.action.type)).toEqual(["reject"]);
  expect((await visitor.act(run.id, { type: "reject", why: "duplicate" })).run).toMatchObject({ outcome: "rejected", acting: null });
  const view = await visitor.get<DashboardView>("/api/dashboard");
  expect(view).toMatchObject({ approvedWithoutHelp: { count: 0, of: 1 }, needsPerson: { count: 0 }, held: { count: 0 }, duplicates: { count: 1, amount: 73_160_000 } });
});

it("split: over the order until procurement and the finance lead raise it", async () => {
  const visitor = new Visitor();
  const [run] = await visitor.example("split");
  expect(run).toMatchObject({ outcome: "held", decision: { headline: "R10" }, acting: { name: "Divya" }, order: { value: 100_000_000, usedBefore: 70_000_000 } });

  const raise = run.decision!.question!.choices[0].action;
  expect(raise).toEqual({ type: "raise_po", amount: 5_000_000 });
  const first = await visitor.act(run.id, { ...raise, reason: "Extra cleaning after the fit-out" } as typeof raise);
  expect(first.run).toMatchObject({ outcome: "held", acting: { name: "Farhan" }, firstApproval: { person: { name: "Divya" }, actionLabel: "Raise the order by ₹50,000" } });
  expect(await visitor.order("PO-2003"), "nothing changes until two people agree").toMatchObject({ value: 100_000_000, approvedValue: 70_000_000 });

  expect((await visitor.act(run.id, raise)).run.outcome).toBe("approved");
  expect(await visitor.order("PO-2003")).toMatchObject({ value: 105_000_000, approvedValue: 105_000_000 });
});

it("short: approved once the last 20 chairs arrive", async () => {
  const visitor = new Visitor();
  const [run] = await visitor.example("short");
  expect(run).toMatchObject({ outcome: "held", decision: { headline: "R9" }, acting: { name: "Ravi" } });
  expect(run.order!.lines[0]).toMatchObject({ ordered: 100, accepted: 80, billedBefore: 0, thisInvoice: 100 });
  const { changed } = await visitor.deliver(delivery("PO-2004", 20));
  expect(changed).toEqual([expect.objectContaining({ runId: run.id, before: "held", after: "approved" })]);
});

it("bank: once two people confirm the new account, our record changes and the old account is questioned", async () => {
  const visitor = new Visitor();
  const [run] = await visitor.example("bank");
  expect(run).toMatchObject({ outcome: "held", decision: { headline: "R11" }, vendor: { bankAccountEnding: "0022", phoneOnFile: "040-5550-0222" } });
  const { run: half } = await visitor.act(run.id, { type: "bank_genuine", reason: "Confirmed by phone and by letter" });
  expect(half).toMatchObject({ outcome: "held", vendor: { bankAccountEnding: "0022" }, firstApproval: { actionLabel: "They changed banks: update our record" } });

  expect(half.alsoChanges, "there is no other invoice").toBeNull();
  const { run: done } = await visitor.act(run.id, { type: "bank_genuine" });
  expect(done).toMatchObject({ outcome: "approved", vendor: { bankAccountEnding: "0099" } });
  expect(done.sentence).toContain("ending 0099");
  // "Again" keeps what happened before. Starting it fresh would also undo the bank change.
  const [first] = await visitor.example("delivery", true);
  expect(first.decision!.failed, "SBP-801 prints the old account").toContain("R11");
});

it("bank: before Farhan agrees, he sees what else the new account changes, and that is what happens", async () => {
  const visitor = new Visitor("examples");
  const { run: asked } = await visitor.act("start-delivery-3", { type: "bank_misprint", reason: "Called them" });
  expect(asked.alsoChanges, "our record doesn't change").toBeNull();

  const other = new Visitor("examples");
  const { run } = await other.act("start-delivery-3", { type: "bank_genuine", reason: "Called them" });
  expect(run.alsoChanges, "SBP-801 and SBP-802 are held already, for their goods").toBe("This also releases SBP-774, ₹1,00,800.");
  const { invoices } = await other.get<DashboardView>("/api/dashboard");
  expect(invoices.find((one) => one.invoiceNumber === "SBP-774")!.outcome, "looking changes nothing").toBe("held");
  expect((await other.run("start-delivery-3")).attempts).toEqual(run.attempts);

  const { alsoChanged, run: agreed } = await other.act("start-delivery-3", { type: "bank_genuine" });
  expect(alsoChanged).toMatchObject([{ invoiceNumber: "SBP-774", after: "approved" }]);
  expect(agreed.alsoChanges).toBeNull();
  const older = await other.run("start-delivery-1");
  expect(older.sentence).toBe("The invoice shows Sri Balaji Packaging's previous account, ending 0022. Our record now has the account ending 0099.");
});

it("bank: invoices approved for the old account say that our record changed, and Farhan is told before he agrees", async () => {
  const visitor = new Visitor("examples");
  await visitor.deliver(delivery("PO-2015", 10_000));
  expect((await visitor.run("start-delivery-1")).accountChanged).toBeNull();
  const { run: asked } = await visitor.act("start-delivery-3", { type: "bank_genuine", reason: "Called them" });
  expect(asked.alsoChanges).toBe("This also releases SBP-774, ₹1,00,800. SBP-801 and SBP-802 are already approved for the old account. Check with the supplier before paying them.");

  const { run: agreed } = await visitor.act("start-delivery-3", { type: "bank_genuine" });
  expect([agreed.outcome, agreed.accountChanged], "it was approved for the new account").toEqual(["approved", null]);
  for (const id of ["start-delivery-1", "start-delivery-2"]) {
    expect(await visitor.run(id)).toMatchObject({
      outcome: "approved", accountChanged: "Our record changed to the account ending 0099 after this was approved. Check with the supplier before paying.",
    });
  }
  expect((await visitor.run("start-clean")).accountChanged, "another supplier").toBeNull();
});

it("bank: an invoice released by a change on another invoice names both people", async () => {
  const visitor = new Visitor("examples");
  await visitor.act("start-delivery-3", { type: "bank_genuine", reason: "Called them" });
  await visitor.act("start-delivery-3", { type: "bank_genuine" });
  const released = await visitor.run("start-bank");
  expect(released.timeline.filter((item) => item.whoKind === "person").map((item) => item.text)).toEqual(["On SBP-803, Asha and Farhan agreed that the supplier changed banks."]);
  const bank = released.checks.find((check) => check.name === "Bank account")!;
  expect(bank.sentence).toMatch(/^The bank account matches our record, changed on \d+ \w{3} by Asha and Farhan\.$/);
  expect(bank.recordSays).toMatch(/^Ends 0099, changed on \d+ \w{3} by Asha and Farhan$/);
  expect((await visitor.run("start-clean")).checks.find((check) => check.name === "Bank account")).toMatchObject({ sentence: "The bank account matches our record (ending 0011).", recordSays: "Ends 0011" });
});

it("clean: approved without anyone", async () => {
  const visitor = new Visitor();
  const [run] = await visitor.example("clean");
  expect(run).toMatchObject({ outcome: "approved", acting: null });
  const view = await visitor.get<DashboardView>("/api/dashboard");
  expect(view).toMatchObject({ approvedWithoutHelp: { count: 1, of: 1 }, needsPerson: { count: 0, people: [] }, held: { count: 0 }, heldByReason: [] });
});

it("sending an example again is caught, and starting it again starts fresh", async () => {
  const visitor = new Visitor();
  const [first] = await visitor.example("clean");
  const [again] = await visitor.example("clean", true);
  expect(again).toMatchObject({ outcome: "blocked", decision: { headline: "R6" } });

  const [fresh] = await visitor.example("clean");
  expect(fresh.outcome).toBe("approved");
  expect((await visitor.send("GET", `/api/runs/${first.id}`)).status, "the earlier runs are gone").toBe(404);
  expect((await visitor.order("PO-2001")).lines[0].billedApproved).toBe(120);
});

it("every example can run side by side in one workspace and still ends the same", async () => {
  const visitor = new Visitor();
  const keys = ["messy", "delivery", "duplicate", "split", "short", "bank", "clean"];
  const results = await Promise.all(keys.map((key) => visitor.example(key)));
  expect(results.map((runs) => runs.map((run) => run.outcome))).toEqual([
    ["needs_review"], ["held", "held", "held"], ["blocked"], ["held"], ["held"], ["held"], ["approved"],
  ]);
  const { needsPerson, held, heldByReason } = await visitor.get<DashboardView>("/api/dashboard");
  expect([needsPerson.count, held.count]).toEqual([7, 6]);
  expect(heldByReason[0]).toMatchObject({ rule: "R9", count: 3 });
});

it("month-end lists what was received and not yet approved, with the reason", async () => {
  const visitor = new Visitor();
  await Promise.all(["messy", "split", "short", "clean"].map((key) => visitor.example(key)));
  const view = await visitor.get<MonthEndView>("/api/month-end");
  const row = (po: string) => view.rows.filter((one) => one.poNumber === po);

  expect(row("PO-2004")).toEqual([{
    poNumber: "PO-2004", vendorName: "Nimbus Office Systems Pvt Ltd", what: "Ergonomic mesh chair", quantity: "80 chairs", amount: 33_600_000,
    why: "NOS-355: held. 100 billed, 80 received. 20 chairs haven't arrived.", runId: expect.any(String), hasOpenInvoice: true,
    debitAccount: "Furniture and equipment", creditAccount: "Goods received, not invoiced", calculation: "80 chairs x ₹4,200", evidence: "GRN-3004, 22 Dec 2026",
  }]);
  expect(row("PO-2003")).toMatchObject([{ what: "Deep cleaning, Unit 2, December 2026", quantity: "1 month", amount: 35_000_000, runId: expect.any(String) }]);
  expect(row("PO-2011").map((one) => one.why)[0], "it waits for someone to confirm the order").toMatch(/^NOS-360: needs review/);
  expect(row("PO-2009")).toMatchObject([{ quantity: "1,500 cartons", amount: 5_400_000, why: "No invoice has arrived yet.", runId: null }]);
  expect([...row("PO-2001"), ...row("PO-2002"), ...row("PO-1990"), ...row("PO-2015")], "approved, closed or not received").toEqual([]);
  expect(view.total).toBe(view.rows.reduce((sum, one) => sum + one.amount, 0));
  expect(view.asOf).toBe("2026-12-30");
});
