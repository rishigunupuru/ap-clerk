/** An invoice in dollars: its amounts are shown as they are printed, and never added to rupees. */
import { expect, it } from "vitest";
import { SPECS } from "@/lib/demo/specs";
import { formatMoney } from "@/lib/money";
import { drawInvoice } from "@/lib/reading/test-reader";
import type { DashboardView } from "@/lib/views";
import { setUpServiceDatabase, setUpTestReader } from "../support/setup";
import { Visitor } from "../support/visitor";

setUpServiceDatabase("currency");
setUpTestReader();

it("counts as an invoice that needs a person, but adds nothing to the totals", async () => {
  const visitor = new Visitor("examples");
  const before = await visitor.get<DashboardView>("/api/dashboard");
  const run = await visitor.upload(await drawInvoice(SPECS.N6));
  expect(run).toMatchObject({ outcome: "needs_review", sentence: "The invoice is in USD, not rupees." });
  expect(run.stages[1].summary).toContain("USD 73,160 in total");

  const after = await visitor.get<DashboardView>("/api/dashboard");
  expect(after.invoices.find((one) => one.id === run.id)!.total).toBeNull();
  expect(after.needsPerson).toMatchObject({ count: before.needsPerson.count + 1, amount: before.needsPerson.amount });
});

it("writes a foreign amount with its code, and rupees with the sign", () => {
  expect([formatMoney(7_316_000, "USD"), formatMoney(7_316_000, "INR"), formatMoney(7_316_050, null)]).toEqual(["USD 73,160", "₹73,160", "₹73,160.50"]);
});
