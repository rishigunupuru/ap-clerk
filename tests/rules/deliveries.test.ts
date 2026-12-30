/** One delivery, several invoices. The answer must be the same whichever invoice is checked first. */
import { describe, expect, test } from "vitest";
import { field, invoiceFor, OTHER_ACCOUNT, permutations, rupees, seededRandom, Workspace } from "./helpers";

const ALL_ORDERS = permutations([0, 1, 2]);

/** Three invoices for 40, 35 and 25 of the 100 boxes on PO-2099, all waiting. The third may print another bank account. */
function threeInvoices(options: { challans: boolean; wrongBank: boolean }): Workspace {
  const ws = new Workspace();
  const order = ws.addOrder("PO-2099", "BAL", 100, 1000);
  [40, 35, 25].forEach((qty, i) => {
    ws.add(invoiceFor(order, { number: `SBP-${800 + i}`, qty }, {
      challanNumbers: options.challans ? [field(`DC-${"ABC"[i]}`)] : [],
      ...(options.wrongBank && i === 2 ? { bankAccount: field(OTHER_ACCOUNT) } : {}),
    }));
  });
  expect(ws.settle().every((outcome) => outcome === "held")).toBe(true);
  return ws;
}

/** Runs the same deliveries in all six orders and returns the one result they must share. */
function resultInEveryOrder(options: { challans: boolean; wrongBank: boolean }, deliveries: { qty: number; challanNo?: string }[], recheckEachTime = false) {
  const results = ALL_ORDERS.map((order) => {
    const ws = threeInvoices(options);
    for (const { qty, challanNo } of deliveries) {
      ws.deliver("PO-2099", qty, { challanNo });
      if (recheckEachTime) ws.settle(order);
    }
    return ws.settle(order).join(", ");
  });
  expect(new Set(results).size).toBe(1);
  return results[0];
}

describe("one truck, three invoices", () => {
  test("N8 everything arrives by challan, but the third has the wrong bank account", () => {
    expect(resultInEveryOrder({ challans: true, wrongBank: true }, [{ qty: 40, challanNo: "DC-A" }, { qty: 35, challanNo: "DC-B" }, { qty: 25, challanNo: "DC-C" }]))
      .toBe("approved, approved, held");
  });

  test("N9 the truck brings only the second and third challans", () => {
    expect(resultInEveryOrder({ challans: true, wrongBank: false }, [{ qty: 35, challanNo: "DC-B" }, { qty: 25, challanNo: "DC-C" }]))
      .toBe("held, approved, approved");
  });

  test("N10 60 arrive without a challan: it asks and never guesses", () => {
    expect(resultInEveryOrder({ challans: false, wrongBank: false }, [{ qty: 60 }])).toBe("needs_review, needs_review, needs_review");
  });

  test("N11 all 100 arrive, so no challan is needed", () => {
    expect(resultInEveryOrder({ challans: false, wrongBank: true }, [{ qty: 100 }])).toBe("approved, approved, held");
  });

  test("N12 one challan delivered in two trips", () => {
    expect(resultInEveryOrder({ challans: true, wrongBank: true }, [{ qty: 30, challanNo: "DC-A" }, { qty: 10, challanNo: "DC-A" }, { qty: 35, challanNo: "DC-B" }]))
      .toBe("approved, approved, held");
  });

  test("75 at once and 74 plus 1 give the same answer", () => {
    const options = { challans: false, wrongBank: true };
    const atOnce = resultInEveryOrder(options, [{ qty: 75 }]);
    expect(atOnce).toBe("needs_review, needs_review, held");
    expect(resultInEveryOrder(options, [{ qty: 74 }, { qty: 1 }], true)).toBe(atOnce);
  });

  test("an invoice may name our GRN number instead of the challan", () => {
    const ws = new Workspace();
    const order = ws.addOrder("PO-2099", "BAL", 100, 1000);
    const { invoice } = ws.receive(invoiceFor(order, { number: "SBP-800", qty: 40 }, { challanNumbers: [field("grn 9001")] }));
    ws.deliver("PO-2099", 40, { grn: "GRN-9001" });
    expect(ws.check(invoice).outcome).toBe("approved");
  });
});

describe("the receiver says which invoice a delivery is for", () => {
  test("the question offers each delivery, and the answer settles it", () => {
    const ws = threeInvoices({ challans: false, wrongBank: false });
    const grn = ws.deliver("PO-2099", 60);
    ws.settle();
    const [first, second, third] = ws.invoices;
    expect(first.result!.sentence).toBe("60 boxes can still be billed, but 3 open invoices bill 100.");
    expect(first.result!.question).toMatchObject({ rule: "R9q", role: "receiver", personId: "ravi" });
    expect(first.result!.question!.choices[0]).toMatchObject({ label: `It came with ${grn} (60 boxes)`, action: { type: "assign_delivery", grn } });

    expect(ws.act(first, "ravi", { type: "assign_delivery", grn }).outcome).toBe("approved");
    // 20 boxes are left. Neither 35 nor 25 fits, so both wait for more goods.
    expect(ws.settle()).toEqual(["approved", "held", "held"]);
    expect(second.result!.sentence).toBe("35 billed, 60 received. 40 of those are for other invoices, so 15 boxes aren't covered.");
    expect(third.result!.headline).toBe("R9");
  });

  test("nobody else can say where a delivery belongs", () => {
    const ws = threeInvoices({ challans: false, wrongBank: false });
    const grn = ws.deliver("PO-2099", 60);
    ws.settle();
    for (const person of ["asha", "meera", "farhan"]) expect(ws.act(ws.invoices[0], person, { type: "assign_delivery", grn }).headline).toBe("R9q");
  });

  test("two invoices print the same challan: the receiver's choice goes first", () => {
    const ws = new Workspace();
    const order = ws.addOrder("PO-2099", "BAL", 100, 1000);
    const [a, b] = [40, 35].map((qty, i) => ws.add(invoiceFor(order, { number: `SBP-${800 + i}`, qty }, { challanNumbers: [field("DC-X")] })));
    ws.settle();
    const grn = ws.deliver("PO-2099", 50, { challanNo: "DC-X" });
    expect(ws.settle()).toEqual(["needs_review", "needs_review"]);
    expect(ws.act(b, "ravi", { type: "assign_delivery", grn }).outcome).toBe("approved");
    expect(ws.check(a).headline).toBe("R9");
  });

  test("a delivery recorded without a challan can be linked to an invoice that names one", () => {
    const ws = new Workspace();
    const order = ws.addOrder("PO-2099", "BAL", 100, 1000);
    const grn = ws.deliver("PO-2099", 40);
    const decision = ws.receive(invoiceFor(order, { number: "SBP-800", qty: 40 }, { challanNumbers: [field("DC-A")] }));
    expect(decision.sentence).toBe("40 boxes billed, none received yet on challan DC-A.");
    expect(decision.question!.choices[1]).toMatchObject({ action: { type: "assign_delivery", grn } });
    expect(ws.act(decision.invoice, "ravi", { type: "assign_delivery", grn }).outcome).toBe("approved");
  });
});

test("two deliveries can be linked to one invoice, and used-up ones aren't offered", () => {
  const ws = new Workspace();
  const order = ws.addOrder("PO-2099", "BAL", 100, 1000);
  const [one, two] = [ws.deliver("PO-2099", 30), ws.deliver("PO-2099", 20)];
  const [a, b] = [40, 35].map((qty, i) => ws.add(invoiceFor(order, { number: `SBP-${800 + i}`, qty })));
  ws.settle();
  expect(ws.act(a, "ravi", { type: "assign_delivery", grn: one }).sentence).toBe("40 billed, 30 received. 10 more boxes are needed.");
  expect(a.result!.question!.text, "they did arrive, on the other delivery").toContain(`10 more boxes are needed. Did the rest come with ${two}?`);
  expect(a.result!.question!.choices.map((choice) => choice.action), "so a credit note isn't offered yet").toEqual([
    { type: "assign_delivery", grn: "" }, { type: "assign_delivery", grn: two }, { type: "reject", why: "wrong_invoice" }]);
  expect(ws.act(a, "ravi", { type: "assign_delivery", grn: two }).outcome).toBe("approved");
  expect(ws.check(b).question!.choices.map((choice) => choice.action.type)).toEqual(["assign_delivery", "reject"]);
});

test("the smaller of two deliveries is picked: the rest is on the other one, until that is used up too", () => {
  const ws = new Workspace();
  const [a, b] = [["SBP-801", 4000], ["SBP-802", 3500]].map(([number, qty]) => ws.add(invoiceFor(ws.order("PO-2015"), { number: String(number), qty: Number(qty) })));
  const one = ws.deliver("PO-2015", 6000);
  ws.settle();
  expect(ws.act(a, "ravi", { type: "assign_delivery", grn: one }).outcome).toBe("approved");
  const two = ws.deliver("PO-2015", 1500);
  ws.settle();
  const short = ws.act(b, "ravi", { type: "assign_delivery", grn: two });
  expect(short.question!.text).toBe(`3,500 billed, 1,500 received. 2,000 more cartons are needed. Did the rest come with ${one}?`);
  expect(short.question!.choices.map((choice) => choice.action.type)).toEqual(["assign_delivery", "assign_delivery", "reject"]);
  expect(ws.act(b, "ravi", { type: "assign_delivery", grn: one }).outcome).toBe("approved");
});

test("what is kept for an invoice that prints a challan shrinks when its goods go elsewhere", () => {
  // 39 + 28 fit in the 94 that arrived. The second bills 42, more than its challan ever brought.
  for (const order of ALL_ORDERS) {
    const ws = new Workspace();
    const po = ws.addOrder("PO-2099", "BAL", 1000, 1000);
    const [first] = [["DC-B"], ["DC-B"], []].map((challans, i) =>
      ws.add(invoiceFor(po, { number: `SBP-${800 + i}`, qty: [39, 42, 28][i] }, { challanNumbers: challans.map(field) })));
    ws.settle();
    ws.deliver("PO-2099", 40, { challanNo: "DC-C" });
    ws.deliver("PO-2099", 39, { challanNo: "DC-B" });
    ws.note(first, "ravi", { type: "assign_delivery", grn: ws.deliver("PO-2099", 15) });
    expect(ws.settle(order)).toEqual(["approved", "held", "approved"]);
  }
});

test("goods are never counted below zero", () => {
  const ws = new Workspace();
  const order = ws.addOrder("PO-2099", "BAL", 100, 1000);
  ws.deliver("PO-2099", 60, { challanNo: "DC-A" });
  expect(ws.receive(invoiceFor(order, { number: "SBP-800", qty: 60 })).outcome).toBe("approved");
  ws.receive(invoiceFor(order, { number: "SBP-801", qty: 40 }, { challanNumbers: [field("DC-A")] }));
  expect(ws.receive(invoiceFor(order, { number: "SBP-802", qty: 10 })).sentence).toBe("All 60 boxes received were already billed on SBP-800.");
});

test("an invoice held for its bank details keeps its goods, so a later one can't take them", () => {
  const ws = new Workspace();
  const order = ws.addOrder("PO-2099", "BAL", 100, 1000);
  ws.deliver("PO-2099", 60);
  const held = ws.receive(invoiceFor(order, { number: "SBP-800", qty: 60 }, { bankAccount: field(OTHER_ACCOUNT) }));
  expect(held.headline).toBe("R11");
  expect(ws.receive(invoiceFor(order, { number: "SBP-801", qty: 35 })).headline).toBe("R9q");
});

test("two open invoices for the same month: the older one keeps the claim in any order", () => {
  for (const order of permutations([0, 1])) {
    const ws = new Workspace();
    ws.add(invoiceFor(ws.order("PO-2010"), { number: "CFS/101", price: 45000, date: "2026-10-30" }));
    ws.add(invoiceFor(ws.order("PO-2010"), { number: "CFS/102", price: 44000, date: "2026-10-31" }));
    ws.settle();
    ws.confirmations.push({ poNumber: "PO-2010", month: "2026-10", amount: rupees(45000), confirmedBy: "Meera" });
    expect(ws.settle(order)).toEqual(["approved", "held"]);
  }
});

test("the five examples give the same outcomes in all 120 orders", () => {
  for (const order of permutations([0, 1, 2, 3, 4])) {
    const ws = new Workspace();
    const readings = [
      invoiceFor(ws.order("PO-2001"), { number: "DF/2612", qty: 120 }),
      invoiceFor(ws.order("PO-2002"), { number: "INV 1987", qty: 10, date: "2026-12-10" }),
      invoiceFor(ws.order("PO-2003"), { number: "CFS/083", price: 350000 }),
      invoiceFor(ws.order("PO-2004"), { number: "NOS-355", qty: 100 }),
      invoiceFor(ws.order("PO-2005"), { number: "SBP-774", qty: 2000 }, { bankAccount: field(OTHER_ACCOUNT) }),
    ];
    const outcomes: string[] = [];
    for (const i of order) outcomes[i] = ws.receive(readings[i]).outcome;
    expect(outcomes).toEqual(["approved", "blocked", "held", "held", "held"]);
  }
});

test("random mixes of invoices, challans and receiver choices never depend on the order of checking, or approve more than arrived", () => {
  const random = seededRandom(7);
  for (let round = 0; round < 250; round++) {
    const challan = () => random.pick(["DC-A", "DC-B", "DC-C"]);
    const invoices = [0, 1, 2].map(() => ({
      qty: random.whole(5, 50),
      challans: Array.from({ length: random.whole(0, 2) }, challan),
      chosen: random.next() < 0.3 ? `GRN-900${random.whole(0, 2)}` : null,
    }));
    const deliveries = [0, 1, 2].map((i) => ({ grn: `GRN-900${i}`, qty: random.whole(5, 60), challanNo: random.next() < 0.3 ? undefined : challan() }));

    const results = ALL_ORDERS.map((order) => {
      const ws = new Workspace();
      const po = ws.addOrder("PO-2099", "BAL", 1000, 1000);
      for (const [i, { qty, challans }] of invoices.entries()) {
        ws.add(invoiceFor(po, { number: `SBP-${800 + i}`, qty, date: `2026-12-2${i}` }, { challanNumbers: challans.map(field) }));
      }
      ws.settle();
      for (const { qty, challanNo, grn } of deliveries) ws.deliver("PO-2099", qty, { challanNo, grn });
      for (const [i, { chosen }] of invoices.entries()) if (chosen) ws.note(ws.invoices[i], "ravi", { type: "assign_delivery", grn: chosen });

      const outcomes = ws.settle(order);
      const approvedQty = invoices.reduce((sum, { qty }, i) => sum + (outcomes[i] === "approved" ? qty : 0), 0);
      expect(approvedQty).toBeLessThanOrEqual(deliveries.reduce((sum, { qty }) => sum + qty, 0));
      return ws.invoices.map((invoice) => `${invoice.result!.outcome} ${invoice.result!.failed}`).join(" | ");
    });
    expect(new Set(results), JSON.stringify({ invoices, deliveries })).toHaveProperty("size", 1);
  }
}, 30_000); // 1,500 full runs take about 3 seconds alone, and longer on a busy computer.
