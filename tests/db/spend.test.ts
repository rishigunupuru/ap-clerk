/** The AI budget holds, even when many readings are asked for at once. */
import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, expect, it } from "vitest";
import { query } from "../../lib/db/client";
import { ensureSchema } from "../../lib/db/schema";
import { POOL_LIMITS, PUBLIC_READINGS, readingsLeft, release, reserve, settle, spentByPool } from "../../lib/db/spend";
import type { AiUsage } from "../../lib/types";
import { setUpTestDatabase } from "./test-database";

setUpTestDatabase("spend");
beforeAll(ensureSchema);
beforeEach(async () => { await query("delete from spend"); });

const usage = (costMicroUsd: number): AiUsage =>
  ({ model: "test-model", purpose: "read", inputTokens: 1000, outputTokens: 200, costMicroUsd, ms: 900 });

it("30 reservations at once never pass the pool's limit", async () => {
  for (let round = 0; round < 5; round++) {
    await query("delete from spend");
    // $0.20 each, from 30 different visitors. Only 10 fit in $2.
    const results = await Promise.all(Array.from({ length: 30 }, () => reserve("public", randomUUID(), 200_000)));
    expect(results.filter((r) => r.ok)).toHaveLength(10);
    expect(results.filter((r) => !r.ok)).toEqual(Array(20).fill({ ok: false, reason: "pool_limit" }));
    expect((await spentByPool()).public).toBe(POOL_LIMITS.public);
  }
});

it("all four budgets together are exactly the $20 that was paid in", () => {
  expect(Object.values(POOL_LIMITS).reduce((sum, limit) => sum + limit, 0)).toBe(20_000_000);
});

it("a public visitor gets 15 readings, however fast they click", async () => {
  const visitor = randomUUID();
  const results = await Promise.all(Array.from({ length: 30 }, () => reserve("public", visitor, 1_000)));
  expect(results.filter((r) => r.ok)).toHaveLength(PUBLIC_READINGS);
  expect(results.find((r) => !r.ok)).toEqual({ ok: false, reason: "visitor_limit" });
  expect(await readingsLeft("public", visitor, 1_000)).toBe(0);

  expect((await reserve("public", randomUUID(), 1_000)).ok).toBe(true);
  expect((await reserve("reviewer", visitor, 1_000)).ok).toBe(true);
  expect(await readingsLeft("reviewer", visitor, 1_000)).toBeNull();
});

it("a public visitor gets 30 cents, counting what is set aside", async () => {
  const visitor = randomUUID();
  const results = await Promise.all(Array.from({ length: 5 }, () => reserve("public", visitor, 100_000)));
  expect(results.filter((r) => r.ok)).toHaveLength(3);
  expect(results.find((r) => !r.ok)).toEqual({ ok: false, reason: "visitor_cost" });
  expect(await readingsLeft("public", visitor, 1_000)).toBe(0);
  expect((await reserve("public", randomUUID(), 100_000)).ok, "others are not affected").toBe(true);
  expect((await reserve("reviewer", visitor, 400_000)).ok, "private links have no such limit").toBe(true);
});

it("settling replaces the reservation with the real cost, once", async () => {
  const visitor = randomUUID();
  const reservation = await reserve("owner", visitor, 90_000);
  if (!reservation.ok) throw new Error("Expected room in the pool");
  expect((await spentByPool()).owner).toBe(90_000);

  await settle(reservation.id, [usage(20_000), usage(11_000)]);
  await settle(reservation.id, [usage(1)]);
  await release(reservation.id);
  expect(await spentByPool()).toEqual({ reviewer: 0, owner: 31_000, testing: 0, public: 0 });
});

it("releasing gives the money and the reading back", async () => {
  const visitor = randomUUID();
  const reservation = await reserve("public", visitor, 90_000);
  if (!reservation.ok) throw new Error("Expected room in the pool");
  expect(await readingsLeft("public", visitor, 1_000)).toBe(14);
  await release(reservation.id);
  expect(await readingsLeft("public", visitor, 1_000)).toBe(15);
  expect((await spentByPool()).public).toBe(0);
});
