import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MAX_OUTPUT_TOKENS } from "../../lib/reading/claude";
import { maxCostMicroUsd, maxPolicyCostMicroUsd } from "../../lib/reading";
import { costMicroUsd, readerModel } from "../../lib/reading/cost";

// The costs below are worked out with this model's prices.
beforeEach(() => vi.stubEnv("READER_MODEL", "claude-sonnet-5-6"));
afterEach(() => vi.unstubAllEnvs());

test("prices, in millionths of a dollar", () => {
  expect(costMicroUsd("claude-sonnet-5-6", 1_000_000, 0)).toBe(2_000_000);
  expect(costMicroUsd("claude-sonnet-5-6", 0, 1_000_000)).toBe(10_000_000);
  expect(costMicroUsd("claude-sonnet-5-6", 2_500, 1_200)).toBe(17_000);
  expect(costMicroUsd("claude-haiku-5-5", 100_000, 1_000)).toBe(10_500);
  expect(costMicroUsd("claude-haiku-5-5", 200_000, 1_000)).toBe(102_500); // long prompts cost five times more
  expect(costMicroUsd("claude-haiku-5-5", 1, 0)).toBe(1); // rounded up
});

test("a model without a price is refused before it can spend anything", () => {
  vi.stubEnv("READER_MODEL", "claude-unknown");
  expect(() => readerModel()).toThrow("claude-unknown");
});

test("the amount set aside covers two full tries, for each reading", () => {
  const page = "x".repeat(2_000);
  const digital = maxCostMicroUsd({ pages: 1, text: [page], isScan: false });
  expect(digital).toBe(2 * ((5_000 + 4_784 + 2_000) * 2 + MAX_OUTPUT_TOKENS * 10));
  expect(maxCostMicroUsd({ pages: 1, text: [page], isScan: true })).toBe(2 * digital);
  expect(maxCostMicroUsd({ pages: 15, text: [page], isScan: false })).toBeGreaterThan(digital);
  expect(maxPolicyCostMicroUsd("Pay on time.")).toBe(2 * ((5_000 + 12) * 2 + MAX_OUTPUT_TOKENS * 10));
});
