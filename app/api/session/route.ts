/** Which budget this visitor uses, and whether live reading is on. */
import { sessionView } from "@/lib/service/views/session";
import { handle } from "../_lib/handle";

export const GET = handle(async (_request, workspace) => Response.json(await sessionView(workspace)));
