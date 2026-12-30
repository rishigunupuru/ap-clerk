/** The private copy of the demo company that belongs to one visitor. It starts with the example invoices already in the queue. */
import { createWorkspace, findWorkspace, resetWorkspace, type Workspace } from "../db/workspace";
import { todayInIndia } from "./clock";
import { startingQueue } from "./starting-queue";

/** Made on a visitor's first request. New visitors start in the public spending pool. */
export async function workspaceFor(visitorId: string): Promise<Workspace> {
  const existing = await findWorkspace(visitorId);
  if (existing) return existing;
  await createWorkspace(visitorId, "visitor", "public", await startingQueue(todayInIndia()));
  return (await findWorkspace(visitorId))!;
}

export async function resetDemo(visitorId: string): Promise<void> {
  await resetWorkspace(visitorId, await startingQueue(todayInIndia()));
}
