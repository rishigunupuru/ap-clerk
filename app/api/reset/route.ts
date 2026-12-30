/** Puts the visitor's own copy of the demo company back to its starting point. */
import { resetDemo } from "@/lib/service/workspace";
import { handle } from "../_lib/handle";

export const POST = handle(async (_request, { id }) => {
  await resetDemo(id);
  return Response.json({ ok: true });
});
