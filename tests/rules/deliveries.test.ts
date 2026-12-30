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

test("300 random mixes of invoices and deliveries never depend on the order of checking, or approve more than arrived", () => {
  const random = seededRandom(7);
  for (let round = 0; round < 300; round++) {
    const challan = () => (random.next() < 0.5 ? undefined : random.pick(["DC-A", "DC-B"]));
    const invoices = [0, 1, 2].map(() => ({ qty: random.whole(5, 50), challanNo: challan() }));
    const deliveries = Array.from({ length: random.whole(1, 3) }, () => ({ qty: random.whole(5, 60), challanNo: challan() }));

    const results = ALL_ORDERS.map((order) => {
      const ws = new Workspace();
      const po = ws.addOrder("PO-2099", "BAL", 1000, 1000);
      invoices.forEach(({ qty, challanNo }, i) =>
        ws.add(invoiceFor(po, { number: `SBP-${800 + i}`, qty, date: `2026-12-2${i}` }, { challanNumbers: challanNo ? [field(challanNo)] : [] })));
      ws.settle();
      deliveries.forEach(({ qty, challanNo }) => ws.deliver("PO-2099", qty, { challanNo }));
      const outcomes = ws.settle(order);
      const approvedQty = invoices.reduce((sum, { qty }, i) => sum + (outcomes[i] === "approved" ? qty : 0), 0);
      expect(approvedQty).toBeLessThanOrEqual(deliveries.reduce((sum, { qty }) => sum + qty, 0));
      return ws.invoices.map((invoice) => `${invoice.result!.outcome} ${invoice.result!.failed}`).join(" | ");
    });
    expect(new Set(results), JSON.stringify({ invoices, deliveries })).toHaveProperty("size", 1);
  }
});
