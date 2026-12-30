/** Records a delivery that was previewed first. The token proves that nothing changed since the preview. */
import { recordDelivery } from "@/lib/service/deliveries";
import { saveDeliveryBody } from "../_lib/bodies";
import { handle, readBody } from "../_lib/handle";

export const POST = handle(async (request, { id }) => {
  const { token, ...delivery } = await readBody(request, saveDeliveryBody);
  return Response.json(await recordDelivery(id, delivery, token));
});
