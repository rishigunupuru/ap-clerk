/** Every call to Claude goes through here: set aside the most it could cost, call, then record what it did cost. */
import { release, reserve, settle, type Reservation } from "../db/spend";
import type { Workspace } from "../db/workspace";
import { ReadError } from "../reading";
import type { AiUsage } from "../types";
import { ServiceError } from "./errors";

type Refusal = Extract<Reservation, { ok: false }>["reason"];

export const PAUSED: Record<Refusal, string> = {
  pool_limit: "Live reading is paused, because this demo has used up its AI budget.",
  visitor_limit: "You have used all your live readings.",
};

export async function withinBudget<T extends { usage: AiUsage | AiUsage[] }>(
  { id: ws, pool }: Pick<Workspace, "id" | "pool">, mostMicroUsd: number, callClaude: () => Promise<T>,
): Promise<T> {
  const reservation = await reserve(pool, ws, mostMicroUsd);
  if (!reservation.ok) throw new ServiceError(503, PAUSED[reservation.reason]);
  try {
    const result = await callClaude();
    await settle(reservation.id, [result.usage].flat());
    return result;
  } catch (error) {
    // When we can't know what Claude charged, the whole amount set aside stays counted.
    if (error instanceof ReadError && error.spent.costKnown) {
      const { usage } = error.spent;
      await (usage.length > 0 ? settle(reservation.id, usage) : release(reservation.id));
    }
    throw error;
  }
}
