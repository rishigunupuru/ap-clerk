/** What every page needs: whether Claude can read new invoices right now, and how many wait for a person. */
import { query } from "../../db/client";
import { countWaiting } from "../../db/runs";
import { POOL_LIMITS, readingsLeft, spentByPool } from "../../db/spend";
import { findWorkspace } from "../../db/workspace";
import { maxCostMicroUsd } from "../../reading";
import type { SessionView } from "../../views";
import { todayInIndia } from "../clock";
import { hasSavedExamples, usesTestReader } from "../reader";
import { PAUSED } from "../spending";
import { startingQueue } from "../starting-queue";

/** The least it takes to read anything: one digital page. */
const smallestReading = () => maxCostMicroUsd({ pages: 1, text: [], isScan: false });

/** Every page asks this first, so it never makes a copy of the demo company. Without one, a visitor gets the answer for a new visitor. */
export async function sessionView(visitorId: string): Promise<SessionView> {
  const workspace = await findWorkspace(visitorId);
  const pool = workspace?.pool ?? "public";
  const [left, spent, needsPerson] = await Promise.all([
    readingsLeft(pool, visitorId, smallestReading()), spentByPool(), workspace ? countWaiting(query, visitorId) : waitingAtTheStart(),
  ]);
  const paused = !process.env.ANTHROPIC_API_KEY && !usesTestReader() ? "Live reading isn't switched on here yet."
    : left === 0 ? PAUSED.visitor_limit
    : spent[pool] + smallestReading() > POOL_LIMITS[pool] ? PAUSED.pool_limit
    : null;
  const examples = hasSavedExamples() ? " The examples still work, with readings Claude made earlier." : "";
  const message = paused ? paused + examples : left === null ? null : `You have ${left} live ${left === 1 ? "reading" : "readings"} left.`;
  return { pool, liveReading: paused === null, message, needsPerson };
}

async function waitingAtTheStart(): Promise<number> {
  return (await startingQueue(todayInIndia())).filter(({ decision }) => decision.outcome === "held" || decision.outcome === "needs_review").length;
}
