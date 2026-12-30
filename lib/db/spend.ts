/**
 * The AI budget. Before each reading we reserve the most it could cost; afterwards we record what it did cost.
 * A reservation that is never settled keeps counting, so a crash can't make us overspend.
 */
import { randomUUID } from "node:crypto";
import type { AiUsage } from "../types";
import type { SessionView } from "../views";
import { type Query, query, tx } from "./client";

export type SpendingPool = SessionView["pool"];

/** Limits in millionths of a US dollar. */
export const POOL_LIMITS: Record<SpendingPool, number> = {
  reviewer: 11_000_000,
  owner: 2_500_000,
  testing: 4_500_000,
  public: 2_000_000,
};

/** Each visitor in the public pool gets this many readings, and this much of the money. */
export const PUBLIC_READINGS = 15;
const PUBLIC_COST = 300_000;

export type Refusal = "pool_limit" | "visitor_limit" | "visitor_cost";
export type Reservation = { ok: true; id: string } | { ok: false; reason: Refusal };

/** Why a reading that could cost this much isn't possible now, or null when it is. Money set aside counts as spent. */
export async function whyNot(q: Query, pool: SpendingPool, ws: string, micro: number): Promise<Refusal | null> {
  const [used] = await q<{ cost: number; visitorCost: number; visitorReadings: number }>(
    `select coalesce(sum(coalesce(actual_micro, reserved_micro)), 0) as cost,
            coalesce(sum(coalesce(actual_micro, reserved_micro)) filter (where workspace_id = $2), 0) as "visitorCost",
            count(*) filter (where workspace_id = $2) as "visitorReadings"
     from spend where pool = $1`,
    [pool, ws],
  );
  if (pool === "public" && used.visitorReadings >= PUBLIC_READINGS) return "visitor_limit";
  if (used.cost + micro > POOL_LIMITS[pool]) return "pool_limit";
  if (pool === "public" && used.visitorCost + micro > PUBLIC_COST) return "visitor_cost";
  return null;
}

/** One reservation is one reading, even when a scan is read twice. */
export async function reserve(pool: SpendingPool, ws: string, micro: number): Promise<Reservation> {
  return tx(async (q) => {
    // One reservation per pool at a time. Otherwise two could both see the last dollar as free.
    await q("select pg_advisory_xact_lock(hashtext('spend ' || $1))", [pool]);
    const reason = await whyNot(q, pool, ws, micro);
    if (reason) return { ok: false, reason };
    const id = randomUUID();
    await q("insert into spend (id, pool, workspace_id, reserved_micro) values ($1, $2, $3, $4)", [id, pool, ws, micro]);
    return { ok: true, id };
  });
}

/** Replaces the reservation with what the calls really cost. */
export async function settle(id: string, usage: AiUsage[]): Promise<void> {
  const sum = (pick: (u: AiUsage) => number) => usage.reduce((total, u) => total + pick(u), 0);
  await query(
    `update spend set actual_micro = $2, model = $3, input_tokens = $4, output_tokens = $5
     where id = $1 and actual_micro is null`,
    [id, sum((u) => u.costMicroUsd), usage[0]?.model ?? null, sum((u) => u.inputTokens), sum((u) => u.outputTokens)],
  );
}

/** For a call that was never made. The visitor gets the reading back. */
export async function release(id: string): Promise<void> {
  await query("delete from spend where id = $1 and actual_micro is null", [id]);
}

/** Spent so far in each pool, counting open reservations in full. */
export async function spentByPool(): Promise<Record<SpendingPool, number>> {
  const rows = await query<{ pool: SpendingPool; spent: number }>(
    "select pool, sum(coalesce(actual_micro, reserved_micro)) as spent from spend group by pool",
  );
  const spent = { reviewer: 0, owner: 0, testing: 0, public: 0 };
  for (const row of rows) spent[row.pool] = row.spent;
  return spent;
}

/** How many readings this visitor has left. None when their money no longer covers the smallest one. Null means no limit per visitor. */
export async function readingsLeft(pool: SpendingPool, ws: string, smallestMicro: number): Promise<number | null> {
  if (pool !== "public") return null;
  const [used] = await query<{ readings: number; cost: number }>(
    "select count(*) as readings, coalesce(sum(coalesce(actual_micro, reserved_micro)), 0) as cost from spend where pool = 'public' and workspace_id = $1",
    [ws],
  );
  return used.cost + smallestMicro > PUBLIC_COST ? 0 : Math.max(0, PUBLIC_READINGS - used.readings);
}
