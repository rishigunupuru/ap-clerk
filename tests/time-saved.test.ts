import { expect, test } from "vitest";
import { inHours, MINUTES_BY_HAND, timeSaved } from "../lib/time-saved";

test("the benchmark works out to about 10 minutes an invoice", () => expect(MINUTES_BY_HAND).toBe(10));

test("nine invoices with seven questions", () => {
  expect(timeSaved(9, 7)).toEqual({ byHand: 90, withClerk: 14, saved: 76, percent: 84 });
});

test("a month of 1,000 invoices where one in five needs a person", () => {
  expect(timeSaved(1000, 200)).toEqual({ byHand: 10_000, withClerk: 400, saved: 9_600, percent: 96 });
});

test("it never claims a saving that isn't there", () => {
  expect(timeSaved(0, 0)).toEqual({ byHand: 0, withClerk: 0, saved: 0, percent: 0 });
  expect(timeSaved(1, 1, 1, 5)).toMatchObject({ saved: 0, percent: 0 });
});

test("time in words", () => expect([0, 59, 60, 76, 9600].map(inHours)).toEqual(["0 min", "59 min", "1 h", "1 h 16 min", "160 hours"]));
