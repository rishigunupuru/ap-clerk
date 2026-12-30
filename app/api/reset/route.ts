/** Puts the visitor's own copy of the demo company back to its starting point. */
import { resetWorkspace } from "@/lib/db/workspace";
import { handle } from "../_lib/handle";

export const POST = handle(async (_request, { id }) => {
  await resetWorkspace(id);
  return Response.json({ ok: true });
});
