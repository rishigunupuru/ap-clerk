import { runView } from "@/lib/service/views/run";
import { handle } from "../../_lib/handle";

export const GET = handle<{ id: string }>(async (_request, workspace, { id }) => Response.json(await runView(workspace.id, id)));
