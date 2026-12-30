import { orderView } from "@/lib/service/views/order";
import { handle } from "../../_lib/handle";

export const GET = handle<{ po: string }>(async (_request, { id }, { po }) => Response.json(await orderView(id, po)));
