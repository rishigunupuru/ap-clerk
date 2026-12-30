/** The overview, the lists and the sidebar. Every total must be the sum of the rows it stands for. */
import { expect, it } from "vitest";
import type { DashboardView, InvoiceListView, OrderListItem, OrderView, SessionView } from "@/lib/views";
import { setUpServiceDatabase, setUpTestReader } from "../support/setup";
import { delivery, Visitor } from "../support/visitor";

setUpServiceDatabase("overview");
setUpTestReader();

const overview = (visitor: Visitor) => visitor.get<DashboardView>("/api/dashboard");
const total = (rows: { total: number | null }[]) => ({ count: rows.length, amount: rows.reduce((sum, row) => sum + row.total!, 0) });
const add = (rows: { count: number; amount: number }[]) => ({
  count: rows.reduce((sum, row) => sum + row.count, 0), amount: rows.reduce((sum, row) => sum + row.amount, 0),
});

function expectSumsToMatch(view: DashboardView): void {
  const { invoices, needsPerson, held, heldByReason, byOutcome, approvedWithoutHelp, timeToDecision, aiCostMicroUsd } = view;
  expect({ count: needsPerson.count, amount: needsPerson.amount }).toEqual(total(invoices.filter((run) => run.waitingFor)));
  expect(add(needsPerson.people)).toEqual({ count: needsPerson.count, amount: needsPerson.amount });
  expect(held).toEqual(total(invoices.filter((run) => run.outcome === "held")));
  expect(add(heldByReason)).toEqual(held);
  expect(heldByReason.flatMap((one) => one.invoiceNumbers)).toHaveLength(held.count);
  expect(add(byOutcome)).toEqual(total(invoices));
  expect(approvedWithoutHelp.of).toBe(invoices.length);
  expect(timeToDecision.invoices).toHaveLength(invoices.length);
  expect(aiCostMicroUsd).toBe(invoices.reduce((sum, run) => sum + run.costMicroUsd, 0));
}

it("a new visitor's overview adds up", async () => {
  const view = await overview(new Visitor("examples"));
  expectSumsToMatch(view);
  expect(view.invoices.map((run) => [run.invoiceNumber, run.outcome, run.short, run.stoppedAt])).toEqual([
    ["NOS-360", "needs_review", "No PO number is printed. Is this PO-2011?", 5],
    ["NOS-355", "held", "100 billed, 80 received. 20 chairs haven't arrived.", 5],
    ["CFS/083", "held", "This goes ₹50,000 over the order value.", 5],
    ["SBP-801", "held", "4,000 cartons billed, none received yet.", 5],
    ["SBP-802", "held", "3,500 cartons billed, none received yet.", 5],
    ["SBP-803", "held", "Bank account ends 0099, not 0022.", 6],
    ["SBP-774", "held", "Bank account ends 0099, not 0022.", 6],
    ["INV 1987", "blocked", "The same bill as INV-1987.", 4],
    ["DF/2612", "approved", "Everything matches. No one was asked.", null],
  ]);
  expect(view.needsPerson.people.map((one) => [one.person.name, one.count, one.amount])).toEqual([
    ["Ravi", 3, 125_160_000], ["Asha", 3, 44_248_000], ["Divya", 1, 41_300_000],
  ]);
  expect(view.held).toEqual({ count: 6, amount: 201_740_000 });
  expect(view.heldByReason.map((one) => [one.reason, one.amount])).toEqual([
    ["Goods or work not received", 125_160_000], ["Over the order value", 41_300_000], ["Bank account doesn't match", 35_280_000],
  ]);
  expect(view.approvedWithoutHelp).toEqual({ count: 1, amount: 12_036_000, of: 9 });
  expect(view.duplicates).toEqual({ count: 1, amount: 73_160_000 });
  const seconds = view.timeToDecision.invoices.map((one) => one.seconds).sort((a, b) => a - b);
  expect(view.timeToDecision.typicalSeconds).toBe(seconds[4]);
});

it("the seven steps show what passed, what needs attention and what waits", async () => {
  const { invoices } = await overview(new Visitor("examples"));
  const steps = (number: string) => invoices.find((run) => run.invoiceNumber === number)!.steps.map((step) => step.status);
  expect(steps("NOS-360")).toEqual(["passed", "passed", "passed", "passed", "attention", "passed", "waiting"]);
  expect(steps("SBP-803")).toEqual(["passed", "passed", "passed", "passed", "attention", "attention", "waiting"]);
  expect(steps("INV 1987")).toEqual(["passed", "passed", "passed", "attention", "not_needed", "not_needed", "not_needed"]);
  expect(steps("DF/2612")).toEqual(Array(7).fill("passed"));
});

it("follows a delivery and an answer: only an answered question counts as help", async () => {
  const visitor = new Visitor("examples");
  const { invoices, ms, order } = await visitor.deliver(delivery("PO-2015", 10_000));
  expect(invoices).toHaveLength(3);
  expect(ms).toBeGreaterThanOrEqual(0);
  expect(order.createdOn).toBe("2026-12-08");
  expect(order.invoices.map((run) => [run.invoiceNumber, run.billed[0].qty])).toEqual([["SBP-803", 2_500], ["SBP-802", 3_500], ["SBP-801", 4_000]]);

  const delivered = await overview(visitor);
  expectSumsToMatch(delivered);
  expect(delivered.approvedWithoutHelp).toEqual({ count: 3, amount: 87_636_000, of: 9 });

  await visitor.act("start-messy", { type: "confirm_po", poNumber: "PO-2011" });
  await visitor.act("start-duplicate", { type: "reject", why: "duplicate" });
  const answered = await overview(visitor);
  expectSumsToMatch(answered);
  expect(answered.approvedWithoutHelp.count).toBe(3);
  expect(answered.byOutcome.map((one) => [one.outcome, one.count])).toEqual([["approved", 4], ["held", 4], ["rejected", 1]]);
  expect(answered.duplicates.count).toBe(1);
  const rejected = answered.invoices.find((run) => run.invoiceNumber === "INV 1987")!;
  expect([rejected.stoppedAt, rejected.steps.map((step) => step.status).slice(3)], "it still shows where it stopped").toEqual([4, ["attention", "not_needed", "not_needed", "not_needed"]]);
  expect(answered.invoices.find((run) => run.invoiceNumber === "NOS-360")!.short).toBe("Approved after a person answered.");
});

it("the invoice list searches and filters, and its counts follow the search", async () => {
  const visitor = new Visitor("examples");
  const list = (filter: string) => visitor.get<InvoiceListView>(`/api/invoices${filter}`);
  const numbers = async (filter: string) => (await list(filter)).invoices.map((run) => run.invoiceNumber);

  expect((await list("")).counts).toEqual({ all: 9, needs_person: 7, approved: 1, blocked: 1, rejected: 0, history: 5 });
  expect(await numbers("?tab=needs_person&search=balaji")).toEqual(["SBP-801", "SBP-802", "SBP-803", "SBP-774"]);
  expect((await list("?search=inv1987")).counts, "spaces and dashes don't matter").toMatchObject({ all: 1, blocked: 1, history: 1 });
  expect(await numbers("?search=PO-2015&tab=all")).toEqual(["SBP-801", "SBP-802", "SBP-803"]);
  expect((await list("?search=nobody")).invoices).toEqual([]);
  const [past] = (await list("?tab=history&search=CFS/041")).invoices;
  expect(past).toMatchObject({ isHistory: true, steps: [], stoppedAt: null, short: "Approved before this demo began.", invoiceDate: "2026-09-30" });
  expect((await visitor.send("GET", "/api/invoices?tab=nope")).status).toBe(400);
});

it("the order list shows ordered, received and billed, and agrees with each order's own page", async () => {
  const visitor = new Visitor("examples");
  const orders = await visitor.get<OrderListItem[]>("/api/orders");
  expect(orders).toHaveLength(16);
  const of = (number: string) => orders.find((order) => order.number === number)!;
  expect(of("PO-2004")).toMatchObject({ unit: "chairs", ordered: 100, received: 80, billed: 0, openInvoices: [{ invoiceNumber: "NOS-355", isConfirmed: true }] });
  expect(of("PO-2011")).toMatchObject({ unit: "pieces", ordered: 12, received: 12, billed: 0, openInvoices: [{ invoiceNumber: "NOS-360", isConfirmed: false }] });
  expect(of("PO-2003"), "a service is counted in paise").toMatchObject({ unit: null, ordered: 100_000_000, received: 105_000_000, billed: 70_000_000 });
  for (const order of orders.filter((one) => one.kind === "goods")) {
    const { lines } = await visitor.get<OrderView>(`/api/orders/${order.number}`);
    const sum = (pick: (line: OrderView["lines"][number]) => number) => lines.reduce((all, line) => all + pick(line), 0);
    expect([order.ordered, order.received, order.billed], order.number).toEqual([sum((l) => l.qty), sum((l) => l.accepted), sum((l) => l.billedApproved)]);
  }
});

it("the sidebar count is the number of invoices that wait for a person", async () => {
  const visitor = new Visitor("examples");
  const count = async () => (await visitor.get<SessionView>("/api/session")).needsPerson;
  expect(await count()).toBe(7);
  await visitor.act("start-messy", { type: "confirm_po", poNumber: "PO-2011" });
  expect(await count()).toBe((await overview(visitor)).needsPerson.count);
});
