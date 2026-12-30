import { monthEndView } from "@/lib/service/views/month-end";
import { handle } from "../_lib/handle";

export const GET = handle(async (_request, { id }) => Response.json(await monthEndView(id)));
