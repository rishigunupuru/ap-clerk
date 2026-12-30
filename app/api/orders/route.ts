import { ordersView } from "@/lib/service/views/orders";
import { handle } from "../_lib/handle";

export const GET = handle(async (_request, { id }) => Response.json(await ordersView(id)));
