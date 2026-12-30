/** How an invoice line finds its line on the order. */
import { expect, test } from "vitest";
import { matchLines } from "@/lib/rules/match-lines";
import type { PurchaseOrder } from "@/lib/types";
import { invoiceFor, Workspace, type LineSpec } from "./helpers";

const ws = new Workspace();

function match(order: PurchaseOrder, ...lines: LineSpec[]) {
  return matchLines(invoiceFor(order, { number: "X-1", lines }), order, []).matches.map(({ how, poLineNos }) => `${how} ${poLineNos}`);
}

test.each([
  "Hex bolt M12 x 50 mm, zinc plated", "Hex bolts M12x50", "HEX BOLT M12", "Zinc plated hex bolt M12 x 50 mm (Grade 8.8)",
])("'%s' is the bolt on the order", (description) => {
  expect(match(ws.order("PO-2001"), { description, unit: "Boxes", qty: 60, price: 850 })).toEqual(["description 1"]);
});

test.each(["Hex nut M12, zinc plated", "Hex bolt M16 x 50 mm", "Bolts", "Freight"])("'%s' isn't", (description) => {
  expect(match(ws.order("PO-2001"), { description, unit: "Boxes", qty: 60, price: 850 })).toEqual(["none "]);
});

test("a description that fits two order lines is left for a person", () => {
  const order = structuredClone(ws.order("PO-2001"));
  order.lines.push({ ...order.lines[0], lineNo: 2, itemCode: "HB-M12-70", description: "Hex bolt M12 x 70 mm, zinc plated" });
  expect(match(order, { description: "Hex bolt M12", unit: "Box", qty: 60, price: 850 })).toEqual(["none "]);
  expect(match(order, { description: "Hex bolt M12 x 70", unit: "Box", qty: 60, price: 850 })).toEqual(["description 2"]);
});

test("the item code wins over the description", () => {
  expect(match(ws.order("PO-2011"), { itemCode: "chr erg", description: "Work desk 1200 mm", qty: 4, price: 4200 })).toEqual(["item_code 2"]);
});

test("a bundle must be one line for the whole order value, not a count of something else", () => {
  const order = ws.order("PO-2011");
  const set = { description: "Office furniture set", unit: "Set" };
  expect(match(order, { ...set, qty: 1, price: 76000 })).toEqual(["bundle 1,2,3"]);
  expect(match(order, { ...set, qty: null, price: null, amount: 76000 })).toEqual(["bundle 1,2,3"]);
  expect(match(order, { ...set, qty: 1, price: 70000 })).toEqual(["none "]);
  expect(match(order, { ...set, qty: 4, price: 19000 })).toEqual(["none "]);
  expect(match(order, { ...set, qty: 1, price: 38000 }, { ...set, qty: 1, price: 38000 })).toEqual(["none ", "none "]);
});
