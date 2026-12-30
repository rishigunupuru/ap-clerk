/** Which budget this visitor uses, and whether Claude can read new invoices right now. */
import { POOL_LIMITS, readingsLeft, spentByPool } from "../../db/spend";
import type { Workspace } from "../../db/workspace";
import { maxCostMicroUsd } from "../../reading";
import type { SessionView } from "../../views";
import { hasSavedExamples, usesTestReader } from "../reader";
import { PAUSED } from "../spending";

/** The least it takes to read anything: one digital page. */
const smallestReading = () => maxCostMicroUsd({ pages: 1, text: [], isScan: false });

export async function sessionView({ id: ws, pool }: Workspace): Promise<SessionView> {
  const [left, spent] = await Promise.all([readingsLeft(pool, ws), spentByPool()]);
  const paused = !process.env.ANTHROPIC_API_KEY && !usesTestReader() ? "Live reading isn't switched on here yet."
    : left === 0 ? PAUSED.visitor_limit
    : spent[pool] + smallestReading() > POOL_LIMITS[pool] ? PAUSED.pool_limit
    : null;
  const examples = hasSavedExamples() ? " The examples still work, with readings Claude made earlier." : "";
  const message = paused ? paused + examples : left === null ? null : `You have ${left} live ${left === 1 ? "reading" : "readings"} left.`;
  return { pool, liveReading: paused === null, readingsLeft: left, message };
}
