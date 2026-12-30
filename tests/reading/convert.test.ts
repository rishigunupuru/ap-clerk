import { describe, expect, test } from "vitest";
import { preTax, toReading } from "../../lib/reading/convert";
import { answer, line, p } from "./helpers";

test("a normal invoice", () => {
  const reading = toReading(answer());
  expect(reading.invoiceNumber).toEqual({ value: "DF/2612", source: "Invoice No. DF/2612", page: 1 });
  expect(reading.invoiceDate.value).toBe("2026-12-28");
  expect(reading.currency.value).toBe("INR");
  expect(reading.taxable.value).toBe(10200000);
  expect(reading.total.value).toBe(12036000);
  expect(reading.igst).toEqual({ value: null, source: null, page: null });
  expect(reading.lines[0]).toMatchObject({ lineNo: 1, qty: 120, unit: "Boxes", unitPrice: 85000, amount: 10200000, gstRate: 18 });
});

test("words that can't be converted are kept for a person to see", () => {
  const reading = toReading(answer({ invoiceDate: p("28/13/2026"), docType: null }));
  expect(reading.invoiceDate).toEqual({ value: null, source: "28/13/2026", page: 1 });
  expect(reading.docType).toBe("other");
});

test("wrong sums are not corrected", () => {
  const reading = toReading(answer({ lines: [line({ amount: "1,03,000.00" })], total: p("1,25,000.00") }));
  expect(reading.lines[0].amount).toBe(10300000);
  expect(reading.taxable.value).toBe(10200000);
  expect(reading.total.value).toBe(12500000);
});

describe("filling in what follows from the printed numbers", () => {
  test("a missing line amount", () => expect(toReading(answer({ lines: [line({ amount: null })] })).lines[0].amount).toBe(10200000));
  test("a missing price", () => expect(toReading(answer({ lines: [line({ unitPrice: null })] })).lines[0].unitPrice).toBe(85000));
  test("a missing quantity stays missing, because it is a claim about goods", () => {
    expect(toReading(answer({ lines: [line({ qty: null })] })).lines[0]).toMatchObject({ qty: null, unitPrice: 85000, amount: 10200000 });
  });
  test("a lump sum has only an amount", () => {
    expect(toReading(answer({ lines: [line({ qty: null, unitPrice: null, amount: "76,000.00" })] })).lines[0]).toMatchObject({ qty: null, unitPrice: null, amount: 7600000 });
  });
  test("a missing taxable value is the sum of the lines, with no source", () => {
    const lines = [line(), line({ description: "Freight", qty: null, unitPrice: null, amount: "500.00" })];
    expect(toReading(answer({ taxable: null, lines })).taxable).toEqual({ value: 10250000, source: null, page: null });
  });
  test("no sum when one line has no amount, or there are no lines", () => {
    expect(toReading(answer({ taxable: null, lines: [line(), line({ unitPrice: null, amount: null })] })).taxable.value).toBeNull();
    expect(toReading(answer({ taxable: null, lines: [] })).taxable.value).toBeNull();
  });
  test("the invoice's GST rate is used for lines that don't print one", () => {
    expect(toReading(answer({ gstRate: p("CGST 9% + SGST 9%"), lines: [line({ gstRate: null }), line({ gstRate: "5%" })] })).lines.map((l) => l.gstRate)).toEqual([18, 5]);
  });
  test("the unit can be printed next to the quantity", () => {
    expect(toReading(answer({ lines: [line({ qty: "120 Boxes", unit: null })] })).lines[0]).toMatchObject({ qty: 120, unit: "Boxes" });
  });
});

describe("prices with tax inside", () => {
  const inclusive = (lines: ReturnType<typeof line>[], gstRate = p("18%")) => toReading(answer({ pricesIncludeTax: true, gstRate, lines, taxable: null })).lines[0];

  test("price and amount lose the line's tax", () => {
    expect(inclusive([line({ qty: "12", unitPrice: "13,570.00", amount: "1,62,840.00" })])).toMatchObject({ unitPrice: 1150000, amount: 13800000 });
  });
  test("the invoice rate is used when the line has none", () => {
    expect(inclusive([line({ qty: "10", unitPrice: "105.00", amount: "1,050.00", gstRate: null })], p("5%"))).toMatchObject({ unitPrice: 10000, amount: 100000 });
  });
  test("an amount that is already before tax is left alone", () => {
    expect(inclusive([line({ qty: "12", unitPrice: "13,570.00", amount: "1,38,000.00" })])).toMatchObject({ unitPrice: 1150000, amount: 13800000 });
  });
  test("without a rate nothing is guessed", () => {
    const reading = toReading(answer({ pricesIncludeTax: true, lines: [line({ gstRate: null })] }));
    expect(reading.lines[0]).toMatchObject({ unitPrice: null, amount: null, gstRate: null });
  });
  test("rounding happens once, on the amount", () => {
    expect(preTax(3, 10000, null, 18)).toEqual({ unitPrice: 8475, amount: 25424 }); // not 3 x 84.75 = 254.25
    expect(preTax(3, 10000, 30000, 18)).toEqual({ unitPrice: 8475, amount: 25424 });
    expect(preTax(1000, 9999, 9999000, 18)).toEqual({ unitPrice: 8474, amount: 8473729 }); // 84,737.29
    expect(preTax(7, null, 9900, 12)).toEqual({ unitPrice: 1263, amount: 8839 });
  });
  test("no tax inside changes nothing", () => expect(preTax(3, 3333, 9999, 0)).toEqual({ unitPrice: 3333, amount: 9999 }));
});
