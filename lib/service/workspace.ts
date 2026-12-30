/** The private copy of the demo company that belongs to one visitor. It starts with the example invoices already in the queue. */
import type { SpendingPool } from "../db/spend";
import {
  countNewVisitors, createWorkspace, deleteOldWorkspaces, findWorkspace, resetWorkspace, setWorkspacePool, type Workspace,
} from "../db/workspace";
import { todayInIndia } from "./clock";
import { ServiceError } from "./errors";
import { usesTestReader } from "./reader";
import { startingQueue } from "./starting-queue";

/** One copy takes about 140 KB, so without a limit a script could fill the database in an hour. */
const NEW_VISITORS_PER_HOUR = 300;

/** Made when a visitor first needs it. New visitors start in the public spending pool. `isDoing` is false when they only look. */
export async function workspaceFor(visitorId: string, isDoing: boolean): Promise<Workspace> {
  const existing = await findWorkspace(visitorId, isDoing);
  if (existing) return existing;
  // The browser tests on a developer's machine are far more visitors than that.
  if (!usesTestReader() && (await countNewVisitors()) >= NEW_VISITORS_PER_HOUR) {
    throw new ServiceError(503, "This demo has had too many new visitors in the last hour. Please try again later.");
  }
  await makeCopy(visitorId, "public");
  return (await findWorkspace(visitorId, isDoing))!;
}

/** A private link has its own budget, and it works however many visitors there are. */
export async function openPrivateLink(visitorId: string, pool: SpendingPool): Promise<void> {
  await makeCopy(visitorId, pool);
  await setWorkspacePool(visitorId, pool);
}

export async function resetDemo(visitorId: string): Promise<void> {
  await resetWorkspace(visitorId, await startingQueue(todayInIndia()));
}

/** Every new copy also clears old ones away, so the database can't grow without being cleaned. */
async function makeCopy(visitorId: string, pool: SpendingPool): Promise<void> {
  await createWorkspace(visitorId, "visitor", pool, await startingQueue(todayInIndia()));
  await deleteOldWorkspaces();
}
