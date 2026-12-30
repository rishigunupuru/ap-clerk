/** Two invoices at the same moment. Whoever is first wins, and nothing is ever approved twice. */
import { expect, it } from "vitest";
import { query } from "@/lib/db/client";
import { addServiceConfirmation } from "@/lib/db/receipts";
import { SPECS } from "@/lib/demo/specs";
import type { DeliveryPreview } from "@/lib/views";
import { fileFor } from "../support/replay";
import { setUpServiceDatabase, setUpTestReader } from "../support/setup";
import { drawInvoice } from "@/lib/reading/test-reader";
import { backgroundWork, delivery, fileForm, Visitor } from "../support/visitor";

setUpServiceDatabase("races");
setUpTestReader();

const ROUNDS = 15;
const sendTogether = async (visitor: Visitor, specs: string[]) => {
  const files = await Promise.all(specs.map((spec) => fileFor(spec)));
  return Promise.all(files.map((file) => visitor.upload(file)));
};

it("H14: only one of two invoices gets the last of an order", async () => {
  const winners = new Set<string | null>();
  for (let round = 0; round < ROUNDS; round++) {
    const visitor = new Visitor();
    await visitor.get("/api/session");
    await addServiceConfirmation(query, visitor.id, { poNumber: "PO-2014", month: "2026-12", amount: 23_000_000, confirmedBy: "Meera" });
    const runs = await sendTogether(visitor, ["H14-a", "H14-b"]);
    expect(runs.map((run) => run.outcome).sort(), `round ${round}`).toEqual(["approved", "held"]);
    expect(runs.find((run) => run.outcome === "held")!.decision!.headline).toBe("R10");
    winners.add(runs.find((run) => run.outcome === "approved")!.reading!.invoiceNumber.value);
  }
  expect(winners.size).toBeGreaterThan(0);
});

it("the same invoice sent twice at once is approved once", async () => {
  for (let round = 0; round < ROUNDS; round++) {
    const visitor = new Visitor();
    const runs = await sendTogether(visitor, ["clean", "clean"]);
    expect(runs.map((run) => run.outcome).sort(), `round ${round}`).toEqual(["approved", "blocked"]);
    const approvals = await query("select 1 from approvals where workspace_id = $1 and clean_number = 'DF2612'", [visitor.id]);
    expect(approvals).toHaveLength(1);
  }
});

it("two answers at once count once, even when neither the supplier nor the order is known", async () => {
  const nobody = { value: "Somebody Else Traders", source: null, page: 1 };
  const file = await drawInvoice({ ...SPECS["clean"], number: "SET/1", poNumber: null }, { reading: { supplierName: nobody, supplierGstin: { ...nobody, value: null } }, quality: {} });
  for (let round = 0; round < ROUNDS; round++) {
    const visitor = new Visitor();
    const run = await visitor.upload(file);
    expect(run).toMatchObject({ outcome: "held", decision: { headline: "R3" }, vendor: null });
    const press = () => visitor.send("POST", `/api/runs/${run.id}/actions`, { action: { type: "reject", why: "wrong_invoice" }, attempt: run.attempts.length });
    expect((await Promise.all([press(), press()])).map((response) => response.status).sort(), `round ${round}`).toEqual([200, 409]);
  }
});

it("answers, deliveries and new invoices at once never bill more than arrived", async () => {
  const truck = delivery("PO-2015", 6_000);
  const file = await fileFor("F5");
  for (let round = 0; round < ROUNDS; round++) {
    const visitor = new Visitor();
    const runs = await visitor.example("delivery");
    // Everyone presses at once. Some are told that something changed, which is fine.
    const { token } = await visitor.post<DeliveryPreview>("/api/receipts/preview", truck);
    const responses = await Promise.all([
      visitor.send("POST", "/api/receipts", { ...truck, token }),
      visitor.send("POST", `/api/runs/${runs[2].id}/actions`, { action: { type: "bank_misprint", reason: "Called them" }, attempt: 1 }),
      visitor.send("POST", `/api/runs/${runs[0].id}/recheck`),
      visitor.send("POST", `/api/runs/${runs[1].id}/actions`, { action: { type: "reject", why: "wrong_invoice" }, attempt: 1 }),
      visitor.send("POST", "/api/runs", fileForm(file)),
    ]);
    await backgroundWork();
    for (const { status } of responses) expect([200, 409]).toContain(status);
    const { lines, invoices } = await visitor.order("PO-2015");
    expect(lines[0].billedApproved, `round ${round}`).toBeLessThanOrEqual(lines[0].accepted);
    expect(invoices.every((invoice) => invoice.state === "finished")).toBe(true);
  }
});
