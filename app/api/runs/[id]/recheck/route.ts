/** Runs the rules again on the saved reading. It makes no AI call. */
import { recheck } from "@/lib/service/actions";
import { handle } from "../../../_lib/handle";

export const POST = handle<{ id: string }>(async (_request, workspace, { id }) => Response.json(await recheck(workspace.id, id)));
