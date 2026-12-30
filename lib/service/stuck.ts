/**
 * If a server is stopped halfway, nobody is left to say that the invoice failed. So a run that is older than the
 * longest time a server may work on it is marked as failed the next time someone looks.
 */
import { query } from "../db/client";
import { failRun } from "../db/runs";

const MESSAGE = "The check was cut off before it finished. Try again.";

export async function failStuckRuns(ws: string): Promise<void> {
  const stuck = await query<{ id: string }>(
    "select id from runs where workspace_id = $1 and state = 'running' and created_at < now() - interval '6 minutes'", [ws]);
  for (const { id } of stuck) {
    await failRun(query, ws, id, MESSAGE);
    await query("update run_stages set status = 'error', summary = $3 where workspace_id = $1 and run_id = $2 and status = 'running'", [ws, id, MESSAGE]);
  }
}
