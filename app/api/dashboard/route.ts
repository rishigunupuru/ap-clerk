import { dashboardView } from "@/lib/service/views/dashboard";
import { handle } from "../_lib/handle";

export const GET = handle(async (_request, { id }) => Response.json(await dashboardView(id)));
