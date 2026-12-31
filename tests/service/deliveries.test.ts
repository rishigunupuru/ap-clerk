/** Recording deliveries: only what is possible, only what was previewed, and only once. */
import { expect, it } from "vitest";
import type { DeliveryPreview, DeliveryResult } from "@/lib/views";
import { permutations } from "../rules/helpers";
import { fileFor } from "../support/replay";
import { setUpServiceDatabase, setUpTestReader } from "../support/setup";
import { delivery, Visitor } from "../support/visitor";

setUpServiceDatabase("deliveries");
setUpTestReader();

const send = async (visitor: Visitor, spec: string) => visitor.upload(await fileFor(spec), `${spec}.pdf`);
const preview = (visitor: Visitor, input: unknown) => visitor.post<DeliveryPreview>("/api/receipts/preview", input);

it.each([
  ["a service order", delivery("PO-2003", 1, { unit: "job" }), "PO-2003 is for a service, so there are no goods to receive."],
  ["a closed order", delivery("PO-1990", 1), "PO-1990 is closed, so nothing more can be received on it."],
  ["a date in the future", delivery("PO-2004", 5, { receivedOn: "2026-12-31" }), "31 Dec 2026 hasn't happened yet. Choose the day it arrived."],
  ["a date that doesn't exist", delivery("PO-2004", 5, { receivedOn: "2026-13-40" }), "Choose the day it arrived."],
  ["30 February", delivery("PO-2004", 5, { receivedOn: "2026-02-30" }), "Choose the day it arrived."],
  ["a date before the order was made", delivery("PO-2015", 5, { receivedOn: "2026-12-07" }), "PO-2015 was only created on 8 Dec 2026. Choose the day it arrived."],
  ["nothing counted", delivery("PO-2004", 0), "Type how many you counted."],
  ["half a chair", delivery("PO-2004", 2.5), "Count whole chairs. 2.5 isn't possible."],
  ["fewer than none", delivery("PO-2004", -3, { rejectedQty: 5 }), "A count can't be below zero."],
  ["another unit", delivery("PO-2015", 4_000, { unit: "packet" }), "PO-2015 is in pieces, not packets. Count it in pieces."],
  ["more than was ordered", delivery("PO-2004", 25), "PO-2004 is for 100 chairs, and 80 were accepted before. You can accept 20 more. Count the rest as rejected."],
  ["a challan already used", delivery("PO-2004", 5, { challanNo: "nos dc 118" }), "Challan NOS/DC/118 was already recorded on 22 Dec 2026 as GRN-3004."],
  ["a line that isn't on the order", { ...delivery("PO-2004", 5), lines: [{ lineNo: 9, unit: "piece", challanQty: null, acceptedQty: 5, rejectedQty: 0 }] }, "PO-2004 has no line 9."],
  ["the same line twice", { ...delivery("PO-2004", 5), lines: [...delivery("PO-2004", 5).lines, ...delivery("PO-2004", 5).lines] }, "The same order line is there twice."],
])("refuses %s", async (_name, input, message) => {
  const visitor = new Visitor();
  expect(await visitor.refused("/api/receipts/preview", input)).toEqual({ status: 400, message });
});

it("accepts a unit written differently, and warns when the challan says something else", async () => {
  const visitor = new Visitor();
  const input = delivery("PO-2004", 15, { unit: "Nos.", rejectedQty: 3, challanQty: 20 });
  const { warnings } = await preview(visitor, input);
  expect(warnings).toEqual(["The challan says 20 chairs, but 18 were counted. Only what you accept is used."]);
  const { order } = await visitor.deliver(input);
  expect(order.lines[0]).toMatchObject({ accepted: 95, rejected: 3 });
  expect(order.receipts.at(-1)).toMatchObject({ grn: "GRN-3101", recordedBy: "Ravi" });
});

it("warns when more was counted than the order is for", async () => {
  const { warnings } = await preview(new Visitor(), delivery("PO-2015", 10_000, { rejectedQty: 999_999 }));
  expect(warnings).toEqual(["10,09,999 cartons were counted, but PO-2015 is only for 10,000. Check the numbers."]);
});

it("refuses to save when anything about the order changed since the preview", async () => {
  const changes: [name: string, change: (visitor: Visitor, runId: string) => Promise<unknown>][] = [
    ["another delivery", (visitor) => visitor.deliver(delivery("PO-2004", 5))],
    ["a new invoice", (visitor) => send(visitor, "H8")],
    ["an answer on an invoice", (visitor, runId) => visitor.act(runId, { type: "reject", why: "wrong_invoice" })],
    ["a new policy", async (visitor) => {
      const { draft } = await visitor.post<{ draft: { id: string } }>("/api/policy/draft", { text: "Buyers may accept a price up to 1% above the purchase order." });
      await visitor.post("/api/policy/test", { id: draft.id });
      return visitor.post("/api/policy/approve", { id: draft.id });
    }],
  ];
  for (const [name, change] of changes) {
    const visitor = new Visitor();
    const run = await send(visitor, "short");
    const input = delivery("PO-2004", 10);
    const { token } = await preview(visitor, input);
    await change(visitor, run.id);
    const before = await visitor.order("PO-2004");
    expect(await visitor.refused("/api/receipts", { ...input, token }), name).toEqual({ status: 409, message: "Something on this order changed after you checked it." });
    expect(await visitor.order("PO-2004"), name).toEqual(before);
    // Looking again gives a token that works.
    expect((await visitor.deliver(input)).grn, name).toMatch(/^GRN-310\d$/);
  }
});

it("a token only fits the delivery it was made for", async () => {
  const visitor = new Visitor();
  const { token } = await preview(visitor, delivery("PO-2004", 5));
  expect((await visitor.refused("/api/receipts", { ...delivery("PO-2004", 20), token })).status).toBe(409);
  expect((await visitor.refused("/api/receipts", { ...delivery("PO-2004", 5), token: "made up" })).status).toBe(409);
  expect((await visitor.order("PO-2004")).lines[0].accepted).toBe(80);
});

it("the same delivery saved twice at once is recorded once", async () => {
  for (let round = 0; round < 10; round++) {
    const visitor = new Visitor();
    const input = delivery("PO-2015", 1_000);
    const { token } = await preview(visitor, input);
    const press = () => visitor.send("POST", "/api/receipts", { ...input, token });
    const statuses = (await Promise.all([press(), press()])).map((response) => response.status);
    expect(statuses.sort(), `round ${round}`).toEqual([200, 409]);
    expect((await visitor.order("PO-2015")).lines[0].accepted).toBe(1_000);
  }
});

it("an invoice that is checked early also sees what a later one used up", async () => {
  const visitor = new Visitor();
  const early = await send(visitor, "N7-1"); // waits for the buyer, because its price is a little high
  await send(visitor, "delivery-2");
  await visitor.deliver(delivery("PO-2015", 10_000));
  const { decision } = await visitor.run(early.id);
  expect(decision!.headline).toBe("R8s");
  // The order is worth ₹9,60,000 and SBP-802 has just used ₹3,36,000 of it.
  expect(decision!.checks.find((check) => check.rule === "R10")!.sentence).toBe("This invoice bills ₹96,000 of the ₹6,24,000 left on PO-2015, not counting the price rise.");
});

it("the outcome doesn't depend on the order in which the invoices came or were checked", async () => {
  const specs = ["delivery-1", "delivery-2", "delivery-3"];
  const results = new Set<string>();
  for (const arrival of permutations([0, 1, 2])) {
    const visitor = new Visitor();
    const runs: Record<string, string> = {};
    for (const i of arrival) runs[specs[i]] = (await send(visitor, specs[i])).id;
    const result: DeliveryResult = await visitor.deliver(delivery("PO-2015", 7_500));
    expect(result.order.lines[0].billedApproved).toBeLessThanOrEqual(7_500);
    const outcomes = await Promise.all(specs.map(async (spec) => (await visitor.run(runs[spec])).decision!.headline));
    results.add(JSON.stringify(outcomes));
  }
  // 7,500 came and 10,000 are billed, so nobody gets them until someone says whose they are.
  expect([...results]).toEqual([JSON.stringify(["R9q", "R9q", "R11"])]);
});
