/** People's answers: sent twice, sent late, sent by the wrong hand, or not what was asked. */
import { expect, it } from "vitest";
import { query } from "@/lib/db/client";
import { DEFAULT_SETTINGS } from "@/lib/demo/data";
import { SPECS } from "@/lib/demo/specs";
import type { Action, PolicySettings } from "@/lib/types";
import { fileFor } from "../support/replay";
import { setUpServiceDatabase, setUpTestReader } from "../support/setup";
import { drawInvoice } from "@/lib/reading/test-reader";
import { delivery, Visitor } from "../support/visitor";

setUpServiceDatabase("answers");
setUpTestReader();

const send = async (visitor: Visitor, spec: string) => visitor.upload(await fileFor(spec), `${spec}.pdf`);
const OUT_OF_DATE = { status: 409, message: "This invoice has changed since you opened the page. Reload the page to see what is being asked now." };

it("the same answer sent twice at once counts once", async () => {
  for (let round = 0; round < 10; round++) {
    const visitor = new Visitor();
    const [run] = await visitor.example("messy");
    const press = () => visitor.send("POST", `/api/runs/${run.id}/actions`, { action: { type: "confirm_po", poNumber: "PO-2011" }, attempt: run.attempts.length });
    const statuses = (await Promise.all([press(), press(), press()])).map((response) => response.status);
    expect(statuses.sort(), `round ${round}`).toEqual([200, 409, 409]);
    const after = await visitor.run(run.id);
    expect(after.outcome).toBe("approved");
    expect(after.timeline.filter((item) => item.whoKind === "person")).toHaveLength(1);
  }
});

it.each([
  ["N4", { type: "accept_price", reason: "Steel prices went up" }],
  ["split", { type: "raise_po", amount: 5_000_000, reason: "Extra cleaning" }],
  ["bank", { type: "bank_genuine", reason: "Confirmed by phone" }],
  ["bank", { type: "bank_misprint", reason: "Confirmed by phone" }],
] as [string, Action][])("a double click on the first of two approvals never counts as the second (%s, $type)", async (spec, action) => {
  const visitor = new Visitor();
  const run = await send(visitor, spec);
  const press = () => visitor.send("POST", `/api/runs/${run.id}/actions`, { action, attempt: run.attempts.length });
  const statuses = (await Promise.all([press(), press()])).map((response) => response.status);
  expect(statuses.sort()).toEqual([200, 409]);
  expect(await visitor.refused(`/api/runs/${run.id}/actions`, { action, attempt: run.attempts.length })).toEqual(OUT_OF_DATE);
  expect(await visitor.run(run.id)).toMatchObject({ outcome: "held", acting: { name: "Farhan" } });
});

it("an answer from a page that shows an older check is refused, even with another reason", async () => {
  const visitor = new Visitor();
  const run = await send(visitor, "N4");
  const seen = run.attempts.length;
  const answer = (reason: string, attempt: number) => ({ action: { type: "accept_price", reason }, attempt });
  await visitor.post(`/api/runs/${run.id}/actions`, answer("From the first tab", seen));
  expect(await visitor.refused(`/api/runs/${run.id}/actions`, answer("From the second tab", seen))).toEqual(OUT_OF_DATE);
  expect((await visitor.run(run.id)).acting).toMatchObject({ name: "Farhan" });
  await visitor.post(`/api/runs/${run.id}/actions`, { action: { type: "accept_price" }, attempt: seen + 1 });
  expect((await visitor.run(run.id)).outcome).toBe("approved");
});

it("an old answer can't be replayed later", async () => {
  const visitor = new Visitor();
  const [run] = await visitor.example("messy");
  await visitor.act(run.id, { type: "confirm_po", poNumber: "PO-2011" });
  const again = await visitor.refused(`/api/runs/${run.id}/actions`, { action: { type: "confirm_po", poNumber: "PO-2011" }, attempt: run.attempts.length });
  expect(again).toEqual({ status: 409, message: "This invoice is already approved for payment." });

  const second = await send(visitor, "wrong-total");
  await visitor.act(second.id, { type: "reject", why: "wrong_invoice" });
  expect(await visitor.refused(`/api/runs/${second.id}/actions`, { action: { type: "reject", why: "wrong_invoice" }, attempt: second.attempts.length }))
    .toEqual({ status: 409, message: "This invoice was already rejected." });
});

it("only what the question offers is accepted", async () => {
  const visitor = new Visitor();
  const [short] = await visitor.example("short");
  const [split] = await visitor.example("split");
  const [duplicate] = await visitor.example("duplicate");
  const attempts: [string, Action][] = [
    // Nobody may wave through missing goods, a bank account or a duplicate.
    [short.id, { type: "accept_price", reason: "Fine" }],
    [short.id, { type: "finance_signoff" }],
    // The button that opens the delivery form isn't an answer, and this receipt already counts.
    [short.id, { type: "assign_delivery", grn: "" }],
    [short.id, { type: "assign_delivery", grn: "GRN-3004" }],
    [duplicate.id, { type: "not_duplicate", reason: "Trust me" }],
    // The right button with another amount.
    [split.id, { type: "raise_po", amount: 90_000_000, reason: "More" }],
    [split.id, { type: "confirm_service", month: "2026-12", amount: 1 }],
    [short.id, { type: "accept_text" }],
    // 20 chairs didn't come, so only a credit note for those 20 is offered. More would lower the bill to nothing.
    [short.id, { type: "credit_note", number: "CN/1", lineNo: 1, qty: 100 }],
    [short.id, { type: "credit_note", number: "CN/1", lineNo: 1, qty: 19 }],
    [short.id, { type: "credit_note", number: "CN/1", lineNo: 7, qty: 20 }],
  ];
  for (const [id, action] of attempts) {
    expect(await visitor.refused(`/api/runs/${id}/actions`, { action, attempt: 1 }), JSON.stringify(action)).toEqual(OUT_OF_DATE);
  }
  for (const { id, outcome, attempts: before, timeline } of [short, split, duplicate]) {
    expect(await visitor.run(id)).toMatchObject({ outcome, attempts: before, timeline });
  }
});

it("a request can't say who is acting", async () => {
  const visitor = new Visitor();
  const run = await send(visitor, "N4");
  await visitor.post(`/api/runs/${run.id}/actions`, { action: { type: "accept_price", reason: "Agreed", personId: "farhan", role: "finance_lead" }, personId: "farhan", attempt: run.attempts.length });
  const { firstApproval, timeline } = await visitor.run(run.id);
  expect(firstApproval?.person.name).toBe("Meera");
  expect(timeline.at(-2)).toMatchObject({ who: "Meera, Buyer", text: "Accepted the price. Reason: Agreed" });
});

it("asks for a reason where one is needed", async () => {
  const visitor = new Visitor();
  const [run] = await visitor.example("bank");
  for (const reason of [undefined, "", "   "]) {
    expect(await visitor.refused(`/api/runs/${run.id}/actions`, { action: { type: "bank_misprint", reason }, attempt: run.attempts.length }))
      .toEqual({ status: 400, message: "Write a short reason first. It is kept in the record." });
  }
  expect((await visitor.run(run.id)).firstApproval).toBeNull();
});

it("a typed value is read like a printed one, or refused with an example", async () => {
  const visitor = new Visitor();
  const wrong = await send(visitor, "wrong-total");
  const type = (value: string) => ({ action: { type: "correct_field", field: "total", value }, attempt: wrong.attempts.length });
  expect(await visitor.refused(`/api/runs/${wrong.id}/actions`, type("about seventy thousand")))
    .toEqual({ status: 400, message: '"about seventy thousand" can\'t be read. Type it like this: 1,20,360.00.' });
  const { run } = await visitor.act(wrong.id, type("Rs. 73,160.00").action as Action);
  expect(run).toMatchObject({ outcome: "approved", reading: { total: { value: 7_316_000 } } });
  expect(run.timeline.map((item) => item.text)).toContain("Corrected the total to Rs. 73,160.00.");

  // A date in the future was misread. The person types it the Indian way.
  const late = await visitor.upload(await drawInvoice({ ...SPECS["clean"], date: "2027-12-28" }));
  expect(late.decision!.headline).toBe("R1");
  const fixed = await visitor.act(late.id, { type: "correct_field", field: "invoiceDate", value: "28-12-2026" });
  expect(fixed.run).toMatchObject({ outcome: "approved", reading: { invoiceDate: { value: "2026-12-28" } } });
});

it("a correction can lead to a supplier we didn't recognise before", async () => {
  const visitor = new Visitor();
  const spec = SPECS["clean"];
  const nobody = { value: null, source: null, page: null };
  const bytes = await drawInvoice({ ...spec, number: "DF/2999" }, { reading: { supplierName: nobody, supplierGstin: nobody }, quality: {} });
  const unknown = await visitor.upload(bytes);
  expect(unknown).toMatchObject({ vendor: null, decision: { headline: "R1" } });
  const { run } = await visitor.act(unknown.id, { type: "correct_field", field: "supplierGstin", value: "36aazcd0000f1zx" });
  expect(run).toMatchObject({ outcome: "approved", vendor: { name: "Deccan Fasteners Pvt Ltd" }, order: { number: "PO-2001" } });
});

it("our bank record is never changed to an account that isn't printed in full", async () => {
  const visitor = new Visitor();
  const field = (value: string | null) => ({ value, source: value, page: 1 });
  const changes: { bankAccount: string; ifsc: string | null }[] = [{ bankAccount: "XXXXXXXX0099", ifsc: "DEMO0000999" }, { bankAccount: "50200099900099", ifsc: null }];
  for (const [i, { bankAccount, ifsc }] of changes.entries()) {
    const bytes = await drawInvoice({ ...SPECS["bank"], number: `SBP-78${i}` }, { reading: { bankAccount: field(bankAccount), ifsc: field(ifsc) }, quality: {} });
    const run = await visitor.upload(bytes);
    expect(run.decision!.headline).toBe("R11");
    const refusal = await visitor.refused(`/api/runs/${run.id}/actions`, { action: { type: "bank_genuine", reason: "They told us" }, attempt: run.attempts.length });
    expect(refusal).toMatchObject({ status: 400, message: expect.stringContaining("in full") });
    expect((await visitor.run(run.id)).firstApproval).toBeNull();
    await visitor.act(run.id, { type: "reject", why: "fraud" });
  }
});

it("a buyer can confirm extra work in a month that was already confirmed", async () => {
  const visitor = new Visitor();
  await send(visitor, "december-housekeeping");
  const extra = await send(visitor, "N3-other-amount");
  expect(extra).toMatchObject({ outcome: "held", decision: { headline: "R9" }, acting: { name: "Meera" } });
  const confirm = extra.decision!.question!.choices.map((choice) => choice.action).find((action) => action.type === "confirm_service")!;
  expect(confirm).toMatchObject({ month: "2026-12", amount: 4_400_000 });
  expect((await visitor.act(extra.id, confirm)).run.outcome).toBe("approved");
});

it("the AP reviewer records a credit note, although the question is for the receiver", async () => {
  const visitor = new Visitor();
  const run = await send(visitor, "N5");
  await visitor.deliver(delivery("PO-2004", 15, { rejectedQty: 5 }));
  const { run: done } = await visitor.act(run.id, { type: "credit_note", number: "NOS/CN/12", lineNo: 1, qty: 5 });
  expect(done).toMatchObject({ outcome: "approved", decision: { ledger: { billed: [{ lineNo: 1, qty: 95 }] } } });
  expect(done.timeline.find((item) => item.whoKind === "person" && item.text.includes("credit"))?.who).toBe("Asha, AP reviewer");
});

it("goods that never came can be settled with a credit note for exactly what is missing", async () => {
  const visitor = new Visitor();
  const [run] = await visitor.example("short");
  const { run: done } = await visitor.act(run.id, { type: "credit_note", number: "NOS/CN/12", lineNo: 1, qty: 20 });
  expect(done).toMatchObject({ outcome: "approved", decision: { ledger: { billed: [{ lineNo: 1, qty: 80 }], total: 39_648_000 } } });
});

it("an answer has to say which check it belongs to", async () => {
  const visitor = new Visitor();
  const [run] = await visitor.example("bank");
  const answer = (reason: string) => ({ action: { type: "bank_misprint", reason } });
  expect((await visitor.refused(`/api/runs/${run.id}/actions`, answer("Called them"))).status).toBe(400);
  // Two answers at once with different reasons were once taken as two people who agree.
  const both = await Promise.all(["Called them", "Also called"].map((reason) =>
    visitor.send("POST", `/api/runs/${run.id}/actions`, { ...answer(reason), attempt: 1 })));
  expect(both.map((response) => response.status).sort()).toEqual([200, 409]);
  expect(await visitor.run(run.id)).toMatchObject({ outcome: "held", acting: { name: "Farhan" } });
});

it("when the policy has changed the question, the old answer is refused and the page then shows the new question", async () => {
  const visitor = new Visitor();
  const changePolicy = (change: Partial<PolicySettings>) =>
    query("update policy_versions set settings = $2 where workspace_id = $1", [visitor.id, JSON.stringify({ ...DEFAULT_SETTINGS, ...change })]);
  const run = await send(visitor, "H13"); // 1% higher: the buyer alone may accept it
  expect(run.decision!.headline).toBe("R8s");

  // Now it needs a reason and a second person.
  await changePolicy({ smallPriceRisePct: 0.5 });
  expect(await visitor.refused(`/api/runs/${run.id}/actions`, { action: { type: "accept_price" }, attempt: run.attempts.length })).toEqual(OUT_OF_DATE);
  const asked = await visitor.run(run.id);
  expect(asked).toMatchObject({ outcome: "held", decision: { headline: "R8", question: { choices: [{ needsReason: true }, {}] } }, firstApproval: null });
  await visitor.act(run.id, { type: "accept_price", reason: "Steel prices went up" });

  // Back to the old limits, where one person is enough: Meera's answer already counts.
  await changePolicy({});
  expect(await visitor.refused(`/api/runs/${run.id}/actions`, { action: { type: "accept_price" }, attempt: asked.attempts.length + 1 })).toEqual(OUT_OF_DATE);
  expect(await visitor.run(run.id)).toMatchObject({ outcome: "approved", acting: null });
});

it("rejecting one invoice frees its goods for the others", async () => {
  const visitor = new Visitor();
  await send(visitor, "delivery-1");
  await visitor.deliver(delivery("PO-2015", 4_000));
  const second = await send(visitor, "delivery-2"); // 3,500 more, but only 4,000 came and SBP-801 took them
  expect(second.outcome).toBe("held");
  const third = await send(visitor, "delivery-3-right-bank");
  expect(third.outcome).toBe("held");
  await visitor.deliver(delivery("PO-2015", 4_000));
  expect((await visitor.run(second.id)).decision!.headline, "3,500 and 2,500 both want the 4,000").toBe("R9q");

  const { alsoChanged } = await visitor.act(third.id, { type: "reject", why: "wrong_invoice" });
  expect(alsoChanged).toEqual([expect.objectContaining({ runId: second.id, invoiceNumber: "SBP-802", before: "needs_review", after: "approved" })]);
  const { attempts, timeline } = await visitor.run(second.id);
  expect(attempts.at(-1)!.trigger).toBe("On SBP-803, Ravi rejected the invoice");
  expect(timeline.at(-2)).toMatchObject({ whoKind: "person", who: "Ravi, Stores receiver" });
});
