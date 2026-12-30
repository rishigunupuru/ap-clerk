/** Money can't be approved twice, even when two requests arrive at the same moment. */
import { expect, it } from "vitest";
import { type Query, query, tx } from "../../lib/db/client";
import { addHumanDecision, listAttempts, saveDecision } from "../../lib/db/decisions";
import { loadFacts, lockForDecision } from "../../lib/db/facts";
import { listInvoices } from "../../lib/db/runs";
import { clearExample, resetWorkspace } from "../../lib/db/workspace";
import { PEOPLE } from "../../lib/demo/data";
import type { Decision, Facts, Outcome } from "../../lib/types";
import { arrive, BOLTS, madeByHand, newWorkspace, TODAY } from "./samples";
import { setUpTestDatabase } from "./test-database";

setUpTestDatabase("approve_once");

const ROUNDS = 25;

/** Stands in for the rules: hold the invoice when the order has fewer boxes left than it bills. */
function judge(facts: Facts): Decision {
  const order = facts.purchaseOrders.find((o) => o.number === facts.reading.poNumber.value)!;
  const used = facts.others
    .filter((other) => other.outcome === "approved" && other.poNumber === order.number)
    .reduce((sum, other) => sum + other.billed[0].qty, 0);
  return madeByHand(facts, used + facts.reading.lines[0].qty! <= order.lines[0].qty ? "approved" : "held");
}

const save = (q: Query, ws: string, facts: Facts, decision: Decision) =>
  saveDecision(q, ws, { facts, decision, policyVersionId: "policy-1", trigger: "Invoice received" });

/** What the service does for every invoice. */
async function decideInside(q: Query, ws: string, runId: string): Promise<Outcome> {
  await lockForDecision(q, ws, "DEC", ["PO-2001"]);
  const facts = await loadFacts(q, ws, runId, { today: TODAY });
  const decision = judge(facts);
  await save(q, ws, facts, decision);
  return decision.outcome;
}
const decide = (ws: string, runId: string) => tx((q) => decideInside(q, ws, runId));

it("H14: two invoices race for the last of an order and exactly one is approved", async () => {
  for (let round = 0; round < ROUNDS; round++) {
    const ws = await newWorkspace();
    const first = await arrive(ws, { ...BOLTS, number: "DF/1", qty: 70 });
    const second = await arrive(ws, { ...BOLTS, number: "DF/2", qty: 70 });

    const outcomes = await Promise.all([decide(ws, first), decide(ws, second)]);

    expect(outcomes.sort(), `round ${round}`).toEqual(["approved", "held"]);
    const approved = (await listInvoices(query, ws)).filter((i) => i.vendorCode === "DEC" && i.outcome === "approved");
    expect(approved).toHaveLength(1);
  }
});

it("the same invoice sent twice at the same moment is approved once, even without the row locks", async () => {
  for (let round = 0; round < ROUNDS; round++) {
    const ws = await newWorkspace();
    const runs = [await arrive(ws, { ...BOLTS, number: "INV 77", qty: 10 }), await arrive(ws, { ...BOLTS, number: "inv-77", qty: 10 })];

    // No lockForDecision here on purpose: this tests the second lock, the unique key on approvals.
    const results = await Promise.all(runs.map((runId) => tx(async (q) => {
      const facts = await loadFacts(q, ws, runId, { today: TODAY });
      const result = await save(q, ws, facts, madeByHand(facts, "approved"));
      if (!result.saved) await save(q, ws, await loadFacts(q, ws, runId, { today: TODAY }), madeByHand(facts, "blocked"));
      return result;
    })));

    const winner = results.findIndex((result) => result.saved);
    expect(results[winner]).toEqual({ saved: true, attempt: 1 });
    expect(results[1 - winner]).toEqual({ saved: false, reason: "already_approved", byRunId: runs[winner] });
    const outcomes = (await listInvoices(query, ws)).filter((i) => i.vendorCode === "DEC").map((i) => i.outcome);
    expect(outcomes.sort(), `round ${round}`).toEqual(["approved", "blocked"]);
  }
});

it("a recheck, a person's action, a restarted example and a reset at the same moment never block each other", async () => {
  for (let round = 0; round < ROUNDS; round++) {
    const ws = await newWorkspace();
    const runId = await arrive(ws, { ...BOLTS, exampleKey: "clean" });
    const action = async () => tx(async (q) => {
      await addHumanDecision(q, ws, runId, { type: "accept_age" }, PEOPLE[0]);
      await decideInside(q, ws, runId);
    });
    const results = await Promise.allSettled([
      decide(ws, runId), action(), decide(ws, runId), clearExample(query, ws, "clean", ["PO-2001"]), resetWorkspace(ws),
    ]);
    // Losing to the reset is fine: the invoice is gone. Two requests waiting for each other ("deadlock") is not.
    const errors = results.flatMap((r) => (r.status === "rejected" ? [String(r.reason)] : []));
    expect(errors.filter((e) => /deadlock|timeout/.test(e)), `round ${round}`).toEqual([]);
  }
});

it("an approval is removed when the invoice is later held, and other suppliers and years don't clash", async () => {
  const ws = await newWorkspace();
  const approvals = () => query<{ run_id: string }>(
    "select run_id from approvals where workspace_id = $1 and run_id not like 'past-%' order by financial_year", [ws]);
  const decideAs = async (runId: string, outcome: Outcome) => tx(async (q) => {
    const facts = await loadFacts(q, ws, runId, { today: TODAY });
    return save(q, ws, facts, madeByHand(facts, outcome));
  });

  const thisYear = await arrive(ws, { ...BOLTS, date: "2026-12-26" });
  const lastYear = await arrive(ws, { ...BOLTS, date: "2026-03-31" });
  expect((await decideAs(thisYear, "approved")).saved).toBe(true);
  expect((await decideAs(lastYear, "approved")).saved).toBe(true);
  expect(await approvals()).toEqual([{ run_id: lastYear }, { run_id: thisYear }]);

  expect(await decideAs(thisYear, "held")).toEqual({ saved: true, attempt: 2 });
  expect(await approvals()).toEqual([{ run_id: lastYear }]);
  expect((await listAttempts(query, ws, thisYear)).map((a) => [a.n, a.outcome, a.failed])).toEqual([
    [1, "approved", []], [2, "held", ["R10"]],
  ]);
});
