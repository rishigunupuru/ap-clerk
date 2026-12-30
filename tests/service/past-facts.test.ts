/** The sample history must hold up: with the facts of its day, the real rules approve every one of these invoices. */
import { expect, it } from "vitest";
import { DEFAULT_SETTINGS, PAST_INVOICES } from "../../lib/demo/data";
import { pastFacts } from "../../lib/demo/past-facts";
import { evaluate } from "../../lib/rules";

it.each(PAST_INVOICES)("$number was rightly approved, for the amounts we show", (past) => {
  const { outcome, failed, ledger, poNumber } = evaluate(pastFacts(past));
  expect({ outcome, failed, poNumber }).toEqual({ outcome: "approved", failed: [], poNumber: past.poNumber });
  expect(ledger).toMatchObject({ taxable: past.taxable, total: past.total, billed: past.billed, serviceMonth: past.serviceMonth });
});

it("a stricter limit changes the large ones and leaves the small one alone", () => {
  const settings = { ...DEFAULT_SETTINGS, financeSignoffAbove: 10_000_000 };
  const changed = PAST_INVOICES.filter((past) => evaluate({ ...pastFacts(past), settings }).outcome !== "approved");
  expect(changed.map((past) => past.number)).toEqual(["CFS/041", "CFS/058", "NOS-310", "INV-1987"]);
});
