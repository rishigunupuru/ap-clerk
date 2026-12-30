import { describe, expect, it, test } from "vitest";
import { parseAccountNumber, parseCode, parseCurrency, parseDate, parseMoney, parseMonth, parsePercent, parsePoNumber, parseQuantity, parseText } from "../../lib/reading/parse";

describe("dates", () => {
  test.each([
    ["28-Dec-26", "2026-12-28"],
    ["28-DEC-2026", "2026-12-28"],
    ["28 Dec 2026", "2026-12-28"],
    ["28 December 2026", "2026-12-28"],
    ["28th December, 2026", "2026-12-28"],
    ["1st Sept 2026", "2026-09-01"],
    ["28Dec2026", "2026-12-28"],
    ["28 Dec '26", "2026-12-28"],
    ["Dec 28, 2026", "2026-12-28"],
    ["December 28 2026", "2026-12-28"],
    ["Monday, 28 December 2026", "2026-12-28"],
    ["28/12/2026", "2026-12-28"],
    ["28-12-2026", "2026-12-28"],
    ["28.12.2026", "2026-12-28"],
    ["28/12/26", "2026-12-28"],
    ["03/04/2026", "2026-04-03"], // day first: 3 April, not 4 March
    ["5/1/2027", "2027-01-05"],
    ["2026-12-28", "2026-12-28"],
    ["2026/12/28", "2026-12-28"],
    ["28/12/2026 14:30", "2026-12-28"],
    ["2026-12-28T10:00:00", "2026-12-28"],
    ["29 Feb 2028", "2028-02-29"],
  ])("%s", (printed, expected) => expect(parseDate(printed)).toBe(expected));

  test.each(["12/28/2026", "31/02/2026", "29 Feb 2026", "28 Foo 2026", "December 2026", "28/12", "28", "", "within 30 days"])(
    "%j is not a date", (printed) => expect(parseDate(printed)).toBeNull());
});

describe("amounts", () => {
  test.each([
    ["1,20,360.00", 12036000],
    ["Rs. 1,20,360.00", 12036000],
    ["₹1,20,360", 12036000],
    ["₹ 1,03,360/-", 10336000],
    ["INR 120,360.50", 12036050],
    ["120360", 12036000],
    ["0.40", 40],
    ["-0.40", -40],
    ["(0.40)", -40],
    ["(-)0.40", -40],
    ["(-) 0.40", -40],
    ["+0.40", 40],
    ["850.00/box", 85000],
    ["850.00 per box", 85000],
    ["96.00 / Nos.", 9600],
    ["Rs 5,000 only", 500000],
  ])("%s", (printed, expected) => expect(parseMoney(printed)).toBe(expected));

  // A dollar amount stays empty, so it can never be shown or paid as rupees.
  test.each(["$1,200.00", "USD 1,200.00", "nil", "-", "", "1,000 + 180", "as agreed"])(
    "%j is not a rupee amount", (printed) => expect(parseMoney(printed)).toBeNull());
  it("keeps nothing as nothing", () => expect(parseMoney(null)).toBeNull());
});

test.each([
  ["December 2026", "2026-12"],
  ["Dec-26", "2026-12"],
  ["Dec' 2026", "2026-12"],
  ["for the month of December 2026", "2026-12"],
  ["12/2026", "2026-12"],
  ["2026-12", "2026-12"],
  ["01/12/2026 to 31/12/2026", "2026-12"],
  ["01/12/2026-31/12/2026", "2026-12"],
  ["1 Dec 2026 - 31 Dec 2026", "2026-12"],
  ["01-Dec-2026 – 31-Dec-2026", "2026-12"],
  ["1 to 31 December 2026", "2026-12"],
  ["1st-31st December 2026", "2026-12"],
  ["31/12/2026", "2026-12"],
  ["15 Nov 2026 to 14 Dec 2026", null], // two months: a person must say which
  ["December", null],
  ["13/2026", null],
])("month %s is %s", (printed, expected) => expect(parseMonth(printed)).toBe(expected));

test.each([
  ["18%", 18], ["18.00 %", 18], ["@18", 18], ["IGST 18%", 18], ["9% + 9%", 18], ["CGST 2.5% SGST 2.5%", 5],
  ["0%", 0], ["5% and 12%", null], ["Exempt", null], ["9403", null],
])("percent %s is %s", (printed, expected) => expect(parsePercent(printed)).toBe(expected));

test.each([
  ["120", 120, null], ["1,200.000", 1200, null], ["120 Boxes", 120, "Boxes"], ["4 Nos.", 4, "Nos."], ["2.5 Kg", 2.5, "Kg"],
  ["as per order", null, null], ["10 x 12", null, null], [null, null, null],
])("quantity %s", (printed, qty, unit) => expect(parseQuantity(printed)).toEqual({ qty, unit }));

test.each([
  ["₹", "INR"], ["Rs.", "INR"], ["Rs", "INR"], ["INR", "INR"], ["Rupees", "INR"], ["$", "USD"], ["US$", "USD"], ["USD", "USD"],
  ["€", "EUR"], ["£", "GBP"], ["AED", "AED"], ["", null],
])("currency %s is %s", (printed, expected) => expect(parseCurrency(printed)).toBe(expected));

test.each([
  ["PO-2011", "PO-2011", "PO-2011"],
  ["PO 2011", "Ref: PO 2011", "PO-2011"],
  ["po#2011", "po#2011", "PO-2011"],
  ["P.O. No 2011", "P.O. No 2011", "PO-2011"],
  ["2011", "P.O. No. 2011", "PO-2011"],
  ["2011", "Buyer's Order No. 2011", "PO-2011"],
  ["Purchase Order No: 2011", "Purchase Order No: 2011", "PO-2011"],
  ["PO-2011 dt. 10-11-2026", "PO-2011 dt. 10-11-2026", "PO-2011"],
  ["2011", "Ref 2011", "2011"], // not clearly a purchase order, so it stays as printed
  ["Depot 2011", "Depot 2011", "Depot 2011"],
  ["PO/2026/2011", "PO/2026/2011", "PO/2026/2011"],
  ["Verbal, Mr Rao", "PO: Verbal, Mr Rao", "Verbal, Mr Rao"],
  ["N/A", "PO No: N/A", null],
  ["-", "PO No: -", null],
])("PO %s from %j is %s", (printed, quote, expected) => expect(parsePoNumber(printed, quote)).toBe(expected));

test("accounts and codes lose their spaces, but a masked account is not turned into a short one", () => {
  expect(parseAccountNumber("5020 0011 1000 11")).toBe("50200011100011");
  expect(parseAccountNumber("50200011100011 (Current)")).toBe("50200011100011");
  expect(parseAccountNumber("XXXX XXXX 0011")).toBe("XXXX XXXX 0011");
  expect(parseCode("36 AAZCD0000F1ZX")).toBe("36AAZCD0000F1ZX");
  expect(parseCode("N/A")).toBeNull();
  expect(parseText("  INV\n 1987 ")).toBe("INV 1987");
});
