/** What a delivery would change. Nothing is saved. */
import { previewDelivery } from "@/lib/service/deliveries";
import { deliveryBody } from "../../_lib/bodies";
import { handle, readBody } from "../../_lib/handle";

export const POST = handle(async (request, { id }) => Response.json(await previewDelivery(id, await readBody(request, deliveryBody))));
