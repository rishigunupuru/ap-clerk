/** The overview, the lists and the sidebar. Every total must be the sum of the rows it stands for. */
import { expect, it } from "vitest";
import type { DashboardView, InvoiceListView, OrderListItem, OrderView, PolicyPage, SessionView } from "@/lib/views";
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
  const { invoices, needsPerson, held, heldByReason, byOutcome, approvedWithoutHelp, timeToDecision } = view;
  expect({ count: needsPerson.count, amount: needsPerson.amount }).toEqual(total(invoices.filter((run) => run.waitingFor)));
  expect(add(needsPerson.people)).toEqual({ count: needsPerson.count, amount: needsPerson.amount });
  expect(held).toEqual(total(invoices.filter((run) => run.outcome === "held")));
  expect(add(heldByReason)).toEqual(held);
  expect(heldByReason.flatMap((one) => one.invoiceNumbers)).toHaveLength(held.count);
  expect(add(byOutcome)).toEqual(total(invoices));
  expect(approvedWithoutHelp.of).toBe(invoices.length);
  expect(timeToDecision.invoices).toHaveLength(invoices.length);
}

it("a new visitor's overview adds up", async () => {
  const view = await overview(new Visitor("examples"));
  expectSumsToMatch(view);
  expect(view.invoices.map((run) => [run.invoiceNumber, run.outcome, run.short, run.stoppedAt])).toEqual([
    ["NOS-360", "needs_review", "No order number (PO) is printed. Is this PO-2011?", 5],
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
  expect(view.neededPerson, "two people each for CFS/083, SBP-803 and SBP-774").toEqual({ invoices: 7, answers: 10 });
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

it("follows a delivery and an answer: whatever people did is never counted as done without help", async () => {
  const visitor = new Visitor("examples");
  const { invoices, ms, order } = await visitor.deliver(delivery("PO-2015", 10_000));
  expect(invoices).toHaveLength(3);
  expect(ms).toBeGreaterThanOrEqual(0);
  expect(order.createdOn).toBe("2026-12-08");
  expect(order.invoices.map((run) => [run.invoiceNumber, run.billed[0].qty])).toEqual([["SBP-803", 2_500], ["SBP-802", 3_500], ["SBP-801", 4_000]]);

  const delivered = await overview(visitor);
  expectSumsToMatch(delivered);
  expect(delivered.approvedWithoutHelp, "Ravi had to record the delivery first").toEqual({ count: 1, amount: 12_036_000, of: 9 });
  expect(delivered.neededPerson).toEqual({ invoices: 7, answers: 10 });
  const short = (view: DashboardView, number: string) => view.invoices.find((run) => run.invoiceNumber === number)!.short;
  expect(short(delivered, "SBP-801")).toBe("Approved after Ravi recorded the delivery.");

  await visitor.act("start-messy", { type: "confirm_po", poNumber: "PO-2011" });
  await visitor.act("start-duplicate", { type: "reject", why: "duplicate" });
  const answered = await overview(visitor);
  expectSumsToMatch(answered);
  expect(answered.approvedWithoutHelp.count).toBe(1);
  expect(answered.neededPerson, "closing a duplicate is not a question").toEqual({ invoices: 7, answers: 10 });
  expect(answered.byOutcome.map((one) => [one.outcome, one.count])).toEqual([["approved", 4], ["held", 4], ["rejected", 1]]);
  expect(answered.duplicates.count).toBe(1);
  const rejected = answered.invoices.find((run) => run.invoiceNumber === "INV 1987")!;
  expect([rejected.stoppedAt, rejected.steps.map((step) => step.status).slice(3)], "it still shows where it stopped").toEqual([4, ["attention", "not_needed", "not_needed", "not_needed"]]);
  expect(short(answered, "NOS-360")).toBe("Approved after Asha confirmed the order is PO-2011.");
});

it("an invoice released by an answer on another one says so, and time saved never rises", async () => {
  const visitor = new Visitor("examples");
  await visitor.act("start-delivery-3", { type: "bank_genuine", reason: "Confirmed by phone" });
  await visitor.act("start-delivery-3", { type: "bank_genuine" });
  const view = await overview(visitor);
  const released = view.invoices.find((run) => run.invoiceNumber === "SBP-774")!;
  expect([released.outcome, released.short]).toEqual(["approved", "Approved after Asha and Farhan agreed on SBP-803."]);
  expect(view.approvedWithoutHelp.count).toBe(1);
  expect(view.neededPerson, "SBP-803 now also waits for Ravi, and the old account on SBP-801 and SBP-802 is a new question").toEqual({ invoices: 7, answers: 15 });
});

it("an invoice that a policy rejects by itself needed nobody", async () => {
  const visitor = new Visitor();
  const { draft } = await visitor.post<PolicyPage>("/api/policy/draft", { text: "Reject any invoice that has no purchase order number and send it back to the supplier." });
  await visitor.post("/api/policy/test", { id: draft!.id });
  await visitor.post("/api/policy/approve", { id: draft!.id });
  await visitor.example("messy");
  expect(await overview(visitor)).toMatchObject({ byOutcome: [{ outcome: "rejected", count: 1 }], approvedWithoutHelp: { count: 0, of: 1 }, neededPerson: { invoices: 0, answers: 0 } });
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
