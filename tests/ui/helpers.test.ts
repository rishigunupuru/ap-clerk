/** The browser code behind the order, month-end, scores and "How it works" screens that needs no browser. */
import { expect, test } from "vitest";
import { RULE_GROUPS } from "@/components/how/rule-list";
import { toCsv } from "@/lib/client/csv";
import { emptyDraft, parseQuantity, readDraft } from "@/lib/client/delivery";
import { SETTINGS } from "@/lib/client/policy-words";
import { percent } from "@/lib/client/scores";
import { DEFAULT_SETTINGS } from "@/lib/demo/data";
import { RULES } from "@/lib/rules/catalog";
import type { OrderView } from "@/lib/views";

const TODAY = "2026-12-30";

/** Only what the delivery form reads: how much of each line was ordered, and how much has arrived. */
function order(number: string, lines: [ordered: number, accepted: number][], exampleKey: string | null = null): OrderView {
  return { number, createdOn: "2026-12-08", receipts: [], invoices: [{ exampleKey }], lines: lines.map(([qty, accepted], i) => ({ lineNo: i + 1, unit: "piece", qty, accepted })) } as unknown as OrderView;
}
const CARTONS = order("PO-2015", [[10_000, 0]], "delivery");
const CHAIRS = order("PO-2004", [[100, 80]], "short");

test("quantities can be typed with commas, and anything but a whole number is refused", () => {
  expect([parseQuantity("10,000"), parseQuantity(" 20 "), parseQuantity("")]).toEqual([10000, 20, null]);
  expect([parseQuantity("-5"), parseQuantity("10.5"), parseQuantity("ten"), parseQuantity("1e3")]).toEqual([NaN, NaN, NaN, NaN]);
});

test("only the delivery example starts with a challan, and never with a count", () => {
  expect(emptyDraft(CARTONS, TODAY)).toEqual({ challanNo: "SBP/DC/2207", receivedOn: TODAY, lines: [{ lineNo: 1, challanSays: "10,000", counted: "", rejected: "" }] });
  expect(emptyDraft({ ...CARTONS, receipts: [{} as OrderView["receipts"][number]] }, TODAY).challanNo, "it was used already").toBe("");
  expect(emptyDraft(CHAIRS, TODAY).lines[0].challanSays).toBe("");
});

test("on an order with several lines, only the ones that arrived are sent", () => {
  const furniture = order("PO-2011", [[4, 0], [4, 0], [4, 0]]);
  const draft = emptyDraft(furniture, TODAY);
  draft.lines[1].counted = "4";
  const { delivery, errors } = readDraft(draft, furniture, TODAY);
  expect(errors).toEqual({});
  expect(delivery.lines).toEqual([{ lineNo: 2, unit: "piece", challanQty: null, acceptedQty: 4, rejectedQty: 0 }]);
});

test("the form refuses numbers that can't be right, field by field", () => {
  const typed = (counted: string, rejected = "", receivedOn = TODAY) => {
    const draft = { ...emptyDraft(CHAIRS, TODAY), receivedOn };
    Object.assign(draft.lines[0], { counted, rejected });
    return readDraft(draft, CHAIRS, TODAY).errors;
  };
  expect(typed("20")).toEqual({});
  expect(typed("")).toEqual({ "counted-1": "Type how many you counted." });
  expect(typed("twenty")).toMatchObject({ "counted-1": "Type a whole number." });
  expect(typed("21")).toEqual({ "counted-1": "Only 20 can be accepted. Put the rest under Rejected." });
  expect(typed("20", "21", "2099-01-01")).toEqual({ "rejected-1": "This is more than you counted.", receivedOn: "This day hasn't happened yet." });
  expect(typed("20", "", "2026-12-08")).toEqual({});
  expect(typed("20", "", "2025-12-29"), "a mistyped year").toEqual({ receivedOn: "The order was only created on 8 Dec 2026." });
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
