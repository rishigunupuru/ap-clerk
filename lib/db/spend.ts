/**
 * The AI budget. Before each reading we reserve the most it could cost; afterwards we record what it did cost.
 * A reservation that is never settled keeps counting, so a crash can't make us overspend.
 */
import { randomUUID } from "node:crypto";
import type { AiUsage } from "../types";
import type { SessionView } from "../views";
import { query, tx } from "./client";

export type SpendingPool = SessionView["pool"];

/** Limits in millionths of a US dollar. */
export const POOL_LIMITS: Record<SpendingPool, number> = {
  reviewer: 11_000_000,
  owner: 2_500_000,
  testing: 4_500_000,
  public: 2_000_000,
};

/** Each visitor in the public pool gets this many readings. */
export const PUBLIC_READINGS = 15;

export type Reservation = { ok: true; id: string } | { ok: false; reason: "pool_limit" | "visitor_limit" };

/** One reservation is one reading, even when a scan is read twice. */
export async function reserve(pool: SpendingPool, ws: string, micro: number): Promise<Reservation> {
  return tx(async (q) => {
    // One reservation per pool at a time. Otherwise two could both see the last dollar as free.
    await q("select pg_advisory_xact_lock(hashtext('spend ' || $1))", [pool]);
    const [used] = await q<{ total: number; byVisitor: number }>(
      `select coalesce(sum(coalesce(actual_micro, reserved_micro)), 0) as total,
              count(*) filter (where workspace_id = $2) as "byVisitor"
       from spend where pool = $1`,
      [pool, ws],
    );
    if (pool === "public" && used.byVisitor >= PUBLIC_READINGS) return { ok: false, reason: "visitor_limit" };
    if (used.total + micro > POOL_LIMITS[pool]) return { ok: false, reason: "pool_limit" };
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

/** How many readings this visitor has left. Null means no limit per visitor. */
export async function readingsLeft(pool: SpendingPool, ws: string): Promise<number | null> {
  if (pool !== "public") return null;
  const [row] = await query<{ used: number }>(
    "select count(*) as used from spend where pool = 'public' and workspace_id = $1",
    [ws],
  );
  return Math.max(0, PUBLIC_READINGS - row.used);
}
