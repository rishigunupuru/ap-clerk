/** The browser code behind the order, month-end, scores and "How it works" screens that needs no browser. */
import { expect, test } from "vitest";
import { RULE_GROUPS } from "@/components/how/rule-list";
import { toCsv } from "@/lib/client/csv";
import { emptyDraft, parseQuantity, readDraft } from "@/lib/client/delivery";
import { SETTINGS } from "@/lib/client/policy-words";
import { percent } from "@/lib/client/scores";
import { DEFAULT_SETTINGS } from "@/lib/demo/data";
import { RULES } from "@/lib/rules/catalog";
import { CARTONS, CARTONS_ARRIVED, ORDERS } from "./page-fixtures";

const TODAY = "2026-12-30";

test("quantities can be typed with commas, and anything but a whole number is refused", () => {
  expect([parseQuantity("10,000"), parseQuantity(" 20 "), parseQuantity("")]).toEqual([10000, 20, null]);
  expect([parseQuantity("-5"), parseQuantity("10.5"), parseQuantity("ten"), parseQuantity("1e3")]).toEqual([NaN, NaN, NaN, NaN]);
});

test("only the delivery example starts with a challan, and never with a count", () => {
  expect(emptyDraft(CARTONS, TODAY)).toEqual({ challanNo: "SBP/DC/2207", receivedOn: TODAY, lines: [{ lineNo: 1, challanSays: "10,000", counted: "", rejected: "" }] });
  expect(emptyDraft(CARTONS_ARRIVED, TODAY).challanNo).toBe("");
  expect(emptyDraft(ORDERS["PO-2004"], TODAY).lines[0].challanSays).toBe("");
});

test("on an order with several lines, only the ones that arrived are sent", () => {
  const order = ORDERS["PO-2011"];
  const draft = emptyDraft(order, TODAY);
  draft.lines[1].counted = "4";
  expect(readDraft(draft, order, TODAY).errors).toEqual({ "counted-2": "Only 0 can be accepted. Put the rest under Rejected." });
  const nothingYet = { ...order, lines: order.lines.map((line) => ({ ...line, accepted: 0 })) };
  const { delivery, errors } = readDraft(draft, nothingYet, TODAY);
  expect(errors).toEqual({});
  expect(delivery.lines).toEqual([{ lineNo: 2, unit: "piece", challanQty: null, acceptedQty: 4, rejectedQty: 0 }]);
});

test("a delivery where everything was rejected can still be recorded", () => {
  const draft = emptyDraft(CARTONS, TODAY);
  Object.assign(draft.lines[0], { counted: "50", rejected: "50" });
  const { delivery, errors } = readDraft(draft, CARTONS, TODAY);
  expect(errors).toEqual({});
  expect(delivery.lines[0]).toMatchObject({ acceptedQty: 0, rejectedQty: 50 });
});

test("text in the CSV can't become a formula, and quotes and commas survive", () => {
  expect(toCsv([['=HYPERLINK("http://x")', "+1", "-1", "@a", " =1+1", "\tx"]])).toBe(`"'=HYPERLINK(""http://x"")","'+1","'-1","'@a","' =1+1","'\tx"\r\n`);
  expect(toCsv([["Bolts, M12", 350000, "PO-2001"]])).toBe('"Bolts, M12",350000,"PO-2001"\r\n');
});

test("a score is rounded down, so 100% always means every one", () => {
  expect([percent(39, 40), percent(1999, 2000), percent(5, 5), percent(0, 0)]).toEqual(["97.5%", "99.9%", "100%", "Not measured"]);
});

test("the screen names every setting", () => {
  expect(SETTINGS.map((setting) => setting.key).sort()).toEqual(Object.keys(DEFAULT_SETTINGS).sort());
  expect(SETTINGS.map((setting) => setting.value(DEFAULT_SETTINGS))).toEqual(["Up to 2%", "Up to ₹5,000", "Ask a person", "Not needed", "No limit"]);
});

test("How it works shows every rule once", () => {
  expect(RULE_GROUPS.flatMap((group) => group.rules).sort()).toEqual(RULES.map((rule) => rule.id).sort());
});
